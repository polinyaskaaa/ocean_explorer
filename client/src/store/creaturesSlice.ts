import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { ApiError } from '../api/client';
import { creaturesApi } from '../api/endpoints';
import type { Creature } from '../types';

interface CreaturesState {
  items: Creature[];
  /** Океан, якому належать `items` (або який зараз завантажується). */
  oceanSlug: string | null;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
  selectedId: string | null;
}

const initialState: CreaturesState = {
  items: [],
  oceanSlug: null,
  status: 'idle',
  error: null,
  selectedId: null,
};

export const fetchCreatures = createAsyncThunk<Creature[], string, { rejectValue: string }>(
  'creatures/fetch',
  async (oceanSlug, { rejectWithValue }) => {
    try {
      const { creatures } = await creaturesApi.list(oceanSlug);
      return creatures;
    } catch (err) {
      return rejectWithValue(err instanceof ApiError ? err.message : 'Не вдалося завантажити мешканців');
    }
  },
);

const creaturesSlice = createSlice({
  name: 'creatures',
  initialState,
  reducers: {
    selectCreature(state, action: PayloadAction<string>) {
      state.selectedId = action.payload;
    },
    closeCreature(state) {
      state.selectedId = null;
    },
    /** Контент змінився (адмінка) — наступне занурення має перезавантажити список. */
    invalidateCreatures(state) {
      state.status = 'idle';
      state.oceanSlug = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCreatures.pending, (state, action) => {
        state.status = 'loading';
        state.error = null;
        state.selectedId = null;
        if (state.oceanSlug !== action.meta.arg) state.items = [];
        state.oceanSlug = action.meta.arg;
      })
      .addCase(fetchCreatures.fulfilled, (state, action) => {
        // Відповідь на запит до океану, з якого користувач уже пішов, ігноруємо.
        if (action.meta.arg !== state.oceanSlug) return;
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(fetchCreatures.rejected, (state, action) => {
        if (action.meta.arg !== state.oceanSlug) return;
        state.status = 'failed';
        state.error = action.payload ?? 'Не вдалося завантажити мешканців';
      });
  },
});

export const { selectCreature, closeCreature, invalidateCreatures } = creaturesSlice.actions;
export default creaturesSlice.reducer;

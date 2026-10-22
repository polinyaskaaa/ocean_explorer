import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { ApiError } from '../api/client';
import { oceansApi } from '../api/endpoints';
import type { Ocean } from '../types';

interface OceansState {
  items: Ocean[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

const initialState: OceansState = {
  items: [],
  status: 'idle',
  error: null,
};

export const fetchOceans = createAsyncThunk<Ocean[], void, { rejectValue: string }>(
  'oceans/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const { oceans } = await oceansApi.list();
      return oceans;
    } catch (err) {
      return rejectWithValue(err instanceof ApiError ? err.message : 'Не вдалося завантажити океани');
    }
  },
);

const oceansSlice = createSlice({
  name: 'oceans',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchOceans.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchOceans.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(fetchOceans.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload ?? 'Не вдалося завантажити океани';
      });
  },
});

export default oceansSlice.reducer;

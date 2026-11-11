import { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http-error';
import { prisma } from '../../lib/prisma';
import { findOceansBySlugs } from '../oceans/oceans.service';
import type { CreateCreatureInput, UpdateCreatureInput } from './creatures.schemas';

const oceanSlugs = { select: { slug: true }, orderBy: { sortOrder: 'asc' } } satisfies Prisma.Creature$oceansArgs;

const photoSelect = {
  select: { url: true, author: true, license: true, sourceUrl: true },
  orderBy: { sortOrder: 'asc' },
} satisfies Prisma.Creature$photosArgs;

const publicSelect = {
  id: true,
  name: true,
  latinName: true,
  description: true,
  diet: true,
  size: true,
  weight: true,
  lifespan: true,
  habitat: true,
  imageUrl: true,
  depth: true,
  motion: true,
  oceans: oceanSlugs,
  photos: photoSelect,
  _count: { select: { questions: true } },
} satisfies Prisma.CreatureSelect;

const adminInclude = {
  questions: { orderBy: { createdAt: 'asc' } },
  oceans: oceanSlugs,
  photos: photoSelect,
} satisfies Prisma.CreatureInclude;

type PublicRow = Prisma.CreatureGetPayload<{ select: typeof publicSelect }>;
type AdminRow = Prisma.CreatureGetPayload<{ include: typeof adminInclude }>;

function toPublic({ _count, oceans, ...creature }: PublicRow) {
  return { ...creature, oceans: oceans.map((o) => o.slug), questionCount: _count.questions };
}

function toAdmin({ oceans, ...creature }: AdminRow) {
  return { ...creature, oceans: oceans.map((o) => o.slug) };
}

export async function listCreatures(oceanSlug?: string) {
  if (oceanSlug) {
    const exists = await prisma.ocean.count({ where: { slug: oceanSlug } });
    if (!exists) throw HttpError.notFound('Океан не знайдено');
  }

  const creatures = await prisma.creature.findMany({
    where: oceanSlug ? { oceans: { some: { slug: oceanSlug } } } : undefined,
    orderBy: { depth: 'asc' },
    select: publicSelect,
  });

  return creatures.map(toPublic);
}

export async function getCreature(id: string) {
  const creature = await prisma.creature.findUnique({ where: { id }, select: publicSelect });
  if (!creature) throw HttpError.notFound('Мешканця не знайдено');
  return toPublic(creature);
}

export async function getCreatureForAdmin(id: string) {
  const creature = await prisma.creature.findUnique({ where: { id }, include: adminInclude });
  if (!creature) throw HttpError.notFound('Мешканця не знайдено');
  return toAdmin(creature);
}

export async function listCreaturesForAdmin() {
  const creatures = await prisma.creature.findMany({ orderBy: { depth: 'asc' }, include: adminInclude });
  return creatures.map(toAdmin);
}

/**
 * Мешканець має бути досяжним у кожному з обраних океанів: глибина його появи не може
 * перевищувати найглибшу точку жодного з них, інакше в цьому океані він опиниться «під дном».
 */
async function resolveOceans(slugs: string[], depth: number) {
  const oceans = await findOceansBySlugs(slugs);
  const tooShallow = oceans.filter((ocean) => depth > ocean.maxDepth);

  if (tooShallow.length) {
    const list = tooShallow.map((ocean) => `${ocean.name} — до ${ocean.maxDepth} м`).join('; ');
    const message = `Глибина ${depth} м недосяжна в обраних океанах (${list})`;
    throw HttpError.badRequest(message, { depth: [message] });
  }

  return oceans.map((ocean) => ({ slug: ocean.slug }));
}

export async function createCreature(input: CreateCreatureInput) {
  const { questions, latinName, oceans, photos, ...fields } = input;
  const connect = await resolveOceans(oceans, fields.depth);

  const creature = await prisma.creature.create({
    data: {
      ...fields,
      latinName: latinName || null,
      oceans: { connect },
      questions: questions?.length ? { create: questions } : undefined,
      photos: photos?.length ? { create: photos.map((photo, sortOrder) => ({ ...photo, sortOrder })) } : undefined,
    },
    include: adminInclude,
  });

  return toAdmin(creature);
}

export async function updateCreature(id: string, input: UpdateCreatureInput) {
  const current = await getCreatureForAdmin(id);

  const { questions, latinName, oceans, photos, ...fields } = input;

  const nextDepth = fields.depth ?? current.depth;
  const nextOceans = oceans ?? current.oceans;
  const oceanLinks =
    oceans !== undefined || fields.depth !== undefined ? await resolveOceans(nextOceans, nextDepth) : null;

  const creature = await prisma.$transaction(async (tx) => {
    if (questions) {
      await tx.question.deleteMany({ where: { creatureId: id } });
      await tx.question.createMany({
        data: questions.map((q) => ({ ...q, creatureId: id })),
      });
    }

    if (photos) {
      await tx.creaturePhoto.deleteMany({ where: { creatureId: id } });
      await tx.creaturePhoto.createMany({
        data: photos.map((photo, sortOrder) => ({ ...photo, sortOrder, creatureId: id })),
      });
    }

    return tx.creature.update({
      where: { id },
      data: {
        ...fields,
        ...(latinName === undefined ? {} : { latinName: latinName || null }),
        ...(oceans === undefined || !oceanLinks ? {} : { oceans: { set: oceanLinks } }),
      },
      include: adminInclude,
    });
  });

  return toAdmin(creature);
}

export async function deleteCreature(id: string) {
  await getCreatureForAdmin(id);
  await prisma.creature.delete({ where: { id } });
}

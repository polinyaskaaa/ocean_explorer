import { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http-error';
import { prisma } from '../../lib/prisma';

const oceanSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  deepestPoint: true,
  maxDepth: true,
  creatures: { select: { id: true }, orderBy: { depth: 'asc' } },
} satisfies Prisma.OceanSelect;

type OceanRow = Prisma.OceanGetPayload<{ select: typeof oceanSelect }>;

function toPublic({ creatures, ...ocean }: OceanRow) {
  return {
    ...ocean,
    creatureIds: creatures.map((c) => c.id),
    creatureCount: creatures.length,
  };
}

export async function listOceans() {
  const oceans = await prisma.ocean.findMany({ orderBy: { sortOrder: 'asc' }, select: oceanSelect });
  return oceans.map(toPublic);
}

export async function getOcean(slug: string) {
  const ocean = await prisma.ocean.findUnique({ where: { slug }, select: oceanSelect });
  if (!ocean) throw HttpError.notFound('Океан не знайдено');
  return toPublic(ocean);
}

export async function findOceansBySlugs(slugs: string[]) {
  const unique = [...new Set(slugs)];
  const oceans = await prisma.ocean.findMany({
    where: { slug: { in: unique } },
    select: { slug: true, name: true, maxDepth: true },
  });

  const missing = unique.filter((slug) => !oceans.some((ocean) => ocean.slug === slug));
  if (missing.length) {
    const message = `Невідомий океан: ${missing.join(', ')}`;
    throw HttpError.badRequest(message, { oceans: [message] });
  }

  return oceans;
}

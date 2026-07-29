import type { FullVersion, PromptDetail, PromptListItem, VersionSummary } from "./prompts";

/**
 * Wire/props shapes with dates as ISO strings.
 *
 * Server components hand data to client components, and client components also
 * receive the same data back from `fetch` calls to the API. Serializing dates in
 * one place means both paths produce the identical shape, so a client component
 * never has to care which one it got.
 */

export interface VersionSummaryDTO extends Omit<VersionSummary, "createdAt"> {
  createdAt: string;
}

export interface FullVersionDTO extends Omit<FullVersion, "createdAt"> {
  createdAt: string;
}

export interface PromptDetailDTO
  extends Omit<PromptDetail, "createdAt" | "updatedAt" | "deletedAt" | "current" | "versions"> {
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  current: FullVersionDTO;
  versions: VersionSummaryDTO[];
}

export interface PromptListItemDTO
  extends Omit<PromptListItem, "createdAt" | "updatedAt" | "deletedAt"> {
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export function serializeVersionSummary(version: VersionSummary): VersionSummaryDTO {
  return { ...version, createdAt: version.createdAt.toISOString() };
}

export function serializeFullVersion(version: FullVersion): FullVersionDTO {
  return { ...version, createdAt: version.createdAt.toISOString() };
}

export function serializePromptDetail(detail: PromptDetail): PromptDetailDTO {
  return {
    ...detail,
    createdAt: detail.createdAt.toISOString(),
    updatedAt: detail.updatedAt.toISOString(),
    deletedAt: detail.deletedAt?.toISOString() ?? null,
    current: serializeFullVersion(detail.current),
    versions: detail.versions.map(serializeVersionSummary),
  };
}

export function serializePromptListItem(item: PromptListItem): PromptListItemDTO {
  return {
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    deletedAt: item.deletedAt?.toISOString() ?? null,
  };
}

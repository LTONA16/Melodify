/**
 * Mapa de presentación de la Actividad (BR24.4, BR6.4).
 *
 * Traduce tanto los grupos de C8 (respaldo local) como los de `ActivityGateway`
 * (los cinco `kind` públicos de U5) al modelo que `ActividadView` pinta.
 */
import type { ActivityGroupView } from "@melodify/activity";
import type { ActivityEventSummary } from "@melodify/design-system";

import type {
  AppActivityEvent,
  AppActivityGroup,
  AppActivityKind,
} from "../../data/types";

export type ActividadEventKind =
  | ActivityEventSummary["kind"]
  | AppActivityKind;

export interface ActividadEvent {
  eventId: string;
  kind: ActividadEventKind;
  opinionId?: string;
  workTitle?: string;
  excerpt?: string;
  subjectHandle?: string;
  subjectName?: string;
  createdAt: string;
  actorHandle?: string;
}

export interface ActividadSection {
  day: ActivityGroupView["day"];
  label: string;
  events: ActividadEvent[];
}

function toLegacyEvent(
  event: ActivityGroupView["events"][number],
): ActividadEvent {
  const mapped: ActividadEvent = {
    eventId: event.eventId,
    kind: event.kind,
    opinionId: event.opinionId,
    workTitle: event.workTitle,
    createdAt: event.createdAt,
  };

  if (event.actorHandle !== undefined) {
    mapped.actorHandle = event.actorHandle;
  }

  return mapped;
}

export function toActividadSections(
  groups: readonly ActivityGroupView[],
): ActividadSection[] {
  return groups.map((group) => ({
    day: group.day,
    label: group.label,
    events: group.events.map(toLegacyEvent),
  }));
}

function toGatewayEvent(event: AppActivityEvent): ActividadEvent {
  return {
    eventId: event.eventId,
    kind: event.kind,
    createdAt: event.createdAt,
    ...(event.opinionId === undefined ? {} : { opinionId: event.opinionId }),
    ...(event.workTitle === undefined ? {} : { workTitle: event.workTitle }),
    ...(event.excerpt === undefined ? {} : { excerpt: event.excerpt }),
    ...(event.subjectHandle === undefined
      ? {}
      : { subjectHandle: event.subjectHandle }),
    ...(event.subjectName === undefined
      ? {}
      : { subjectName: event.subjectName }),
  };
}

export function toGatewayActividadSections(
  groups: readonly AppActivityGroup[],
): ActividadSection[] {
  return groups.map((group) => ({
    day: group.day,
    label: group.label,
    events: group.events.map(toGatewayEvent),
  }));
}

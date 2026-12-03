/** FullCalendar event colors — agency semantic tokens (theme-aware). */

import { CALENDAR_CARD_TEXT_COLOR } from "@/lib/crm/calendar-task-assignees";

/** @type {Record<string, { bg: string; border: string; text: string }>} */
export const CALENDAR_TASK_STATUS_COLORS = {
  todo: {
    bg: "var(--ds-surface-muted-strong)",
    border: "var(--ds-border)",
    text: CALENDAR_CARD_TEXT_COLOR,
  },
  doing: {
    bg: "var(--agency-brand-soft)",
    border: "var(--agency-brand-border)",
    text: CALENDAR_CARD_TEXT_COLOR,
  },
  review: {
    bg: "var(--agency-warn-soft)",
    border: "var(--agency-warn-border)",
    text: CALENDAR_CARD_TEXT_COLOR,
  },
  done: {
    bg: "var(--agency-ok-soft)",
    border: "var(--agency-ok-border)",
    text: CALENDAR_CARD_TEXT_COLOR,
  },
  blocked: {
    bg: "var(--agency-bad-soft)",
    border: "var(--agency-bad-border)",
    text: CALENDAR_CARD_TEXT_COLOR,
  },
  cancelled: {
    bg: "var(--ds-surface-muted)",
    border: "var(--ds-border-muted)",
    text: "var(--ds-fg-muted)",
  },
};

/**
 * @param {string} status
 */
export function calendarColorsForTaskStatus(status) {
  return CALENDAR_TASK_STATUS_COLORS[status] ?? CALENDAR_TASK_STATUS_COLORS.todo;
}

/** Deadline chips (all-day) */
export const CALENDAR_DEADLINE_COLORS = {
  upcoming: {
    bg: "var(--agency-warn-soft)",
    border: "var(--agency-warn-border)",
  },
  overdue: {
    bg: "var(--agency-bad-soft)",
    border: "var(--agency-bad-border)",
  },
};

/** Google Calendar events — brand-tinted so CRM tasks stand apart. */
export const CALENDAR_GOOGLE_EVENT_COLORS = {
  bg: "var(--agency-brand-soft)",
  border: "var(--agency-brand-border)",
  text: "var(--agency-brand-fg)",
};

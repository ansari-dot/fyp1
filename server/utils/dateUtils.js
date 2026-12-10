'use strict';

/**
 * Parses DATETIME values returned by MySQL (`dateStrings: true`, `timezone: '+00:00'`).
 * Strings shaped like 'YYYY-MM-DD HH:MM:SS' lack a timezone suffix, so plain `new Date(str)`
 * interprets them in the host OS local timezone instead of UTC. Appending 'Z' fixes UTC parity.
 */
const MYSQL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

const parseDbDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (MYSQL_DATETIME_RE.test(trimmed)) {
      return new Date(`${trimmed.replace(' ', 'T')}Z`);
    }
    return new Date(trimmed);
  }
  return new Date(value);
};

module.exports = { parseDbDate };

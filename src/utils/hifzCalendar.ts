import type { CityLocation, HifzProfile } from '../types';
import { calculatePrayerTimes } from '../services/prayerService';

export interface DailyHifzSchedule {
  morning: Date;
  dhuhr: Date;
  maghrib: Date;
  morningHHMM: string;
  dhuhrHHMM: string;
  maghribHHMM: string;
}

function parseHHMMToDate(baseDate: Date, hhmm: string): Date {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setHours(Number.isFinite(h) ? h : 5, Number.isFinite(m) ? m : 30, 0, 0);
  return d;
}

export function formatHHMM(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Resolves today's (or any specific day's) 3 Hifz review times:
 * 1) Morning/primary memorization time (profile.reminderTime)
 * 2) Dhuhr review (calculated Umm Al-Qura Dhuhr for user's city, or user's custom time)
 * 3) Maghrib review (calculated Umm Al-Qura Maghrib for user's city, or user's custom time)
 */
export function resolveDailyHifzSchedule(
  profile: HifzProfile,
  city: CityLocation,
  date: Date = new Date()
): DailyHifzSchedule {
  const computed = calculatePrayerTimes(city.lat, city.lng, date);

  const morning = parseHHMMToDate(date, profile.reminderTime || '05:30');
  const dhuhr =
    profile.dhuhrReviewMode === 'custom' && profile.dhuhrReviewTime
      ? parseHHMMToDate(date, profile.dhuhrReviewTime)
      : new Date(computed.times.dhuhr);
  const maghrib =
    profile.maghribReviewMode === 'custom' && profile.maghribReviewTime
      ? parseHHMMToDate(date, profile.maghribReviewTime)
      : new Date(computed.times.maghrib);

  return {
    morning,
    dhuhr,
    maghrib,
    morningHHMM: formatHHMM(morning),
    dhuhrHHMM: formatHHMM(dhuhr),
    maghribHHMM: formatHHMM(maghrib),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIcsLocalDateTime(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

function formatIcsUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

/**
 * Generates an RFC 5545 .ics calendar file containing 30 upcoming days of Hifz events:
 * - Morning/primary memorization time
 * - Dhuhr recitation review (calculated per day for user's city, or custom override)
 * - Maghrib recitation review (calculated per day for user's city, or custom override)
 * Each event has a VALARM at exact start time (PT0M) and title «تسميع ورد الحفظ — وقف العتيق».
 */
export function generateHifzCalendarICS(
  profile: HifzProfile,
  city: CityLocation,
  daysCount = 30,
  startDate: Date = new Date()
): string {
  const nowStamp = formatIcsUtcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Waqf Al-Ateeq//Hifz Reminders//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:تسميع ورد الحفظ — وقف العتيق',
  ];

  const baseDay = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate()
  );

  for (let offset = 0; offset < daysCount; offset++) {
    const dayDate = new Date(baseDay);
    dayDate.setDate(baseDay.getDate() + offset);
    const schedule = resolveDailyHifzSchedule(profile, city, dayDate);

    const events: Array<{ key: string; start: Date; desc: string }> = [
      {
        key: 'morning',
        start: schedule.morning,
        desc: `ورد الحفظ اليومي يا ${profile.name} — افتح قسم الحفظ في تطبيق وقف العتيق`,
      },
      {
        key: 'dhuhr',
        start: schedule.dhuhr,
        desc: `تسميع ورد اليوم (وقت الظهر · ${city.nameAr}) يا ${profile.name} — تطبيق وقف العتيق`,
      },
      {
        key: 'maghrib',
        start: schedule.maghrib,
        desc: `تسميع ورد اليوم (وقت المغرب · ${city.nameAr}) يا ${profile.name} — تطبيق وقف العتيق`,
      },
    ];

    const dateTag = `${dayDate.getFullYear()}${pad2(dayDate.getMonth() + 1)}${pad2(dayDate.getDate())}`;

    for (const ev of events) {
      const end = new Date(ev.start.getTime() + 15 * 60 * 1000);
      lines.push(
        'BEGIN:VEVENT',
        `UID:waqf-hifz-${dateTag}-${ev.key}@waqf-alateeq.app`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${formatIcsLocalDateTime(ev.start)}`,
        `DTEND:${formatIcsLocalDateTime(end)}`,
        `SUMMARY:${escapeIcsText('تسميع ورد الحفظ — وقف العتيق')}`,
        `DESCRIPTION:${escapeIcsText(ev.desc)}`,
        'BEGIN:VALARM',
        'TRIGGER:PT0M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`حان وقت تسميع وردك يا ${profile.name}`)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadHifzCalendarICS(profile: HifzProfile, city: CityLocation): void {
  const icsContent = generateHifzCalendarICS(profile, city, 30);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'waqf-hifz-30-days.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function daysSinceCalendarExport(exportedAtIso?: string): number | null {
  if (!exportedAtIso) return null;
  const ts = Date.parse(exportedAtIso);
  if (Number.isNaN(ts)) return null;
  return Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24));
}

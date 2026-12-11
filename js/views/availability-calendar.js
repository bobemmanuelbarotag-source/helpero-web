import { bookingWindow, workerBlockingBookings } from "../domain.js";
import { button, element, formatTime12h, toPHDateAndTime } from "../ui.js";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function phDateFromOffset(dayOffset) {
  const nowPH = Date.now() + 8 * 3600_000;
  const base = new Date(nowPH);
  base.setUTCHours(0, 0, 0, 0);
  base.setUTCDate(base.getUTCDate() + dayOffset);
  return {
    isoDate: base.toISOString().slice(0, 10),
    dayName: DAY_NAMES[base.getUTCDay()],
    shortLabel: `${MONTH_NAMES[base.getUTCMonth()]} ${base.getUTCDate()}`,
  };
}

function formatSlotRange(startMs, endMs) {
  const start = toPHDateAndTime(new Date(startMs).toISOString()).time;
  const end = toPHDateAndTime(new Date(endMs).toISOString()).time;
  return `${formatTime12h(start)}–${formatTime12h(end)}`;
}

function suggestOpenTime(worker, dayBookings) {
  const startStr = worker.availability?.startTime || "09:00";
  const endStr = worker.availability?.endTime || "17:00";
  const [sh, sm] = startStr.split(":").map(Number);
  const [eh, em] = endStr.split(":").map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;

  for (let min = startMin; min + 120 <= endMin; min += 60) {
    const slotStart = min;
    const slotEnd = min + 120;
    const overlaps = dayBookings.some(({ startMin: bs, endMin: be }) => slotStart < be && bs < slotEnd);
    if (!overlaps) {
      const hh = String(Math.floor(min / 60)).padStart(2, "0");
      const mm = String(min % 60).padStart(2, "0");
      return `${hh}:${mm}`;
    }
  }
  return startStr;
}

export function renderAvailabilityCalendar(state, worker, { onSelectSlot = null, excludeBookingId = null } = {}) {
  let weekOffset = 0;
  const blocking = workerBlockingBookings(state, worker.id, excludeBookingId);
  const availDays = worker.availability?.days ?? [];
  const hoursText = worker.availability?.startTime && worker.availability?.endTime
    ? `${formatTime12h(worker.availability.startTime)} – ${formatTime12h(worker.availability.endTime)}`
    : "Flexible hours";

  const wrapper = element("section", "availability-calendar");
  const header = element("div", "cal-header");
  const titleWrap = element("div");
  titleWrap.append(
    element("h3", "cal-title", "Availability calendar"),
    element("p", "supporting-text cal-subtitle", onSelectSlot
      ? `Working hours: ${hoursText} · Click an open day to pre-fill date & time`
      : `Working hours: ${hoursText} · Booked slots are blocked automatically`),
  );

  const nav = element("div", "cal-nav");
  const prevBtn = button("‹ Prev", "secondary-action cal-nav-btn");
  const nextBtn = button("Next ›", "secondary-action cal-nav-btn");
  nav.append(prevBtn, nextBtn);
  header.append(titleWrap, nav);

  const grid = element("div", "cal-grid");
  wrapper.append(header, grid);

  function renderWeek() {
    prevBtn.disabled = weekOffset <= 0;
    nextBtn.disabled = weekOffset >= 3;
    grid.replaceChildren();

    const startDay = weekOffset * 7;
    for (let i = 0; i < 7; i++) {
      const { isoDate, dayName, shortLabel } = phDateFromOffset(startDay + i);
      const isWorkingDay = !availDays.length || availDays.includes(dayName);

      const dayBookings = blocking
        .map(b => {
          const win = bookingWindow(b);
          const phStart = toPHDateAndTime(b.scheduledAt);
          if (phStart.date !== isoDate) return null;
          const [h, m] = phStart.time.split(":").map(Number);
          const sMin = h * 60 + m;
          const eMin = sMin + Math.round(win.durationHours * 60);
          return { booking: b, win, startMin: sMin, endMin: eMin };
        })
        .filter(Boolean)
        .sort((a, b) => a.startMin - b.startMin);

      const cell = element("div", "cal-day" + (isWorkingDay ? " is-open" : " is-off"));
      const dayHead = element("div", "cal-day-head");
      dayHead.append(
        element("strong", "cal-day-name", dayName),
        element("span", "cal-day-date", shortLabel),
      );
      cell.append(dayHead);

      if (!isWorkingDay) {
        cell.append(element("span", "cal-off-badge", "Day off"));
      } else {
        cell.append(element("span", "cal-open-badge", dayBookings.length ? `${dayBookings.length} booked` : "Open"));
        for (const entry of dayBookings) {
          cell.append(element("span", "cal-booked-slot", formatSlotRange(entry.win.startMs, entry.win.endMs)));
        }
        if (onSelectSlot) {
          const pickTime = suggestOpenTime(worker, dayBookings);
          const pickBtn = button(`Pick ${formatTime12h(pickTime)}`, "cal-pick-btn");
          pickBtn.addEventListener("click", () => onSelectSlot(isoDate, pickTime));
          cell.append(pickBtn);
        }
      }
      grid.append(cell);
    }
  }

  prevBtn.addEventListener("click", () => {
    if (weekOffset > 0) {
      weekOffset -= 1;
      renderWeek();
    }
  });
  nextBtn.addEventListener("click", () => {
    if (weekOffset < 3) {
      weekOffset += 1;
      renderWeek();
    }
  });

  renderWeek();
  return wrapper;
}

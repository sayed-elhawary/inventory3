const TIME_ZONE = 'Africa/Cairo';

const TIME_API =
  'https://timeapi.io/api/Time/current/zone?timeZone=Africa/Cairo';

let lastSync = null;
let syncInProgress = null;

const getCairoOffset = (timestamp) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp));

  const values = {};

  parts.forEach((part) => {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  });

  const displayedAsUTC = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return displayedAsUTC - Math.floor(timestamp / 1000) * 1000;
};

const parseInternetTime = (data) => {
  const wallClockUTC = Date.UTC(
    data.year,
    data.month - 1,
    data.day,
    data.hour,
    data.minute,
    data.seconds,
    data.milliSeconds || 0
  );

  const offset = getCairoOffset(wallClockUTC);

  return wallClockUTC - offset;
};

export const getInternetNow = () => {
  if (!lastSync) return null;

  const elapsed = performance.now() - lastSync.performanceTime;

  return new Date(lastSync.timestamp + elapsed);
};

export async function syncInternetTime() {
  if (syncInProgress) return syncInProgress;

  syncInProgress = (async () => {
    const requestStart = performance.now();

    const response = await fetch(TIME_API, {
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Time API error: ${response.status}`);
    }

    const data = await response.json();
    const requestEnd = performance.now();

    if (
      !data.year ||
      !data.month ||
      !data.day ||
      data.hour === undefined ||
      data.minute === undefined ||
      data.seconds === undefined
    ) {
      throw new Error('Invalid time API response');
    }

    const serverTimestamp = parseInternetTime(data);

    // تقدير وقت الاستجابة في منتصف مدة الاتصال
    const midpoint = (requestStart + requestEnd) / 2;

    lastSync = {
      timestamp: serverTimestamp,
      performanceTime: midpoint,
    };

    return getInternetNow();
  })();

  try {
    return await syncInProgress;
  } finally {
    syncInProgress = null;
  }
}

export const todayStr = () => {
  const now = getInternetNow();

  if (!now) return '';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const values = {};

  parts.forEach((part) => {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  });

  return `${values.year}-${values.month}-${values.day}`;
};

export const formatCairoDateTime = (date) => {
  if (!date) return '—';

  return new Date(date).toLocaleString('ar-EG', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

export const formatCairoDate = (date) => {
  if (!date) return '—';

  return new Date(date).toLocaleDateString('ar-EG', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

export const formatCairoTime = (date) => {
  if (!date) return '—';

  return new Date(date).toLocaleTimeString('ar-EG', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

export const formatMoney = (n) =>
  new Intl.NumberFormat('ar-EG', {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 2,
  }).format(n || 0);

export const imgUrl = (filename) =>
  filename
    ? `${(import.meta.env.VITE_API_URL || '/api').replace(/\/api\/?$/, '')}/uploads/${filename}`
    : null;

export async function fetchInternetTime() {
  try {
    await syncInternetTime();

    const now = getInternetNow();

    return {
      date: formatCairoDate(now),
      time: formatCairoTime(now),
      iso: now.toISOString(),
      raw: now,
      offline: false,
    };
  } catch (error) {
    console.error('Internet time error:', error);

    // استخدام آخر توقيت إنترنت ناجح، وليس ساعة جهاز الموظف
    const now = getInternetNow();

    if (now) {
      return {
        date: formatCairoDate(now),
        time: formatCairoTime(now),
        iso: now.toISOString(),
        raw: now,
        offline: true,
      };
    }

    return {
      date: 'تعذر الاتصال بمصدر الوقت',
      time: 'غير متاح',
      iso: null,
      raw: null,
      offline: true,
    };
  }
}

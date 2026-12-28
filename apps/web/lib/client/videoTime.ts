/** 75 is "1:15", 3675 is "1:01:15". */
export const formatTime = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  const [h, m, s] = [
    Math.floor(whole / 3600),
    Math.floor(whole / 60) % 60,
    whole % 60,
  ];
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
};

/** "1:15" and "75" are 75. Null for anything that isn't a time. */
export const parseTime = (text: string) => {
  if (!/^\d+(:\d{1,2}){0,2}$/.test(text.trim())) return null;
  return text
    .trim()
    .split(":")
    .reduce((total, part) => total * 60 + Number(part), 0);
};

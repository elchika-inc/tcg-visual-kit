export const palette = {
  n: ["#162941", "#71bdba", "#f3edca"],
  r: ["#28103d", "#e34763", "#ffcb85"],
  sr: ["#13144c", "#7255ef", "#88ffff"],
  ur: ["#381531", "#fb772c", "#fffac2"],
};

export const cardTitle = "天の稜線";

export function artwork(label: string, colors: string[], height: number) {
  const [night, dawn, sun] = colors;
  const rays = Array.from(
    { length: 36 },
    (_, i) => `<path transform="rotate(${i * 10} 315 410)" d="M315 410L310 163L320 163Z" />`,
  ).join("");
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="630" height="${height}">
  <defs><linearGradient id="sky" x2=".3" y2="1">
    <stop stop-color="${night}"/><stop offset=".63" stop-color="${dawn}"/><stop offset="1" stop-color="${night}"/>
  </linearGradient></defs>
  <rect width="630" height="${height}" fill="url(#sky)"/>
  <g transform="translate(0 ${(height - 880) / 2})">
   <g fill="${sun}">${rays}<circle cx="315" cy="410" r="142"/></g>
   <path fill="${dawn}" d="M0 420L170 550L355 330L480 465L630 360V760H0Z"/>
   <path fill="${night}" d="M0 360L240 585L365 500L450 554L630 410V880H0Z"/>
   <path fill="${sun}" d="M295 564L360 617L225 665L405 718L190 666L340 616Z"/>
   <g fill="${sun}" font-family="serif" text-anchor="middle">
    <text x="315" y="124" font-size="33" letter-spacing="12">${cardTitle}</text>
    <text x="315" y="804" font-size="62" letter-spacing="8">${label}</text>
   </g>
   <rect x="30" y="32" width="570" height="816" fill="none" stroke="${sun}" stroke-width="4"/>
  </g></svg>`)}`;
}

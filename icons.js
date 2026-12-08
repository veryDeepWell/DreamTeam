'use strict';
const paths = {
 graph:'<circle cx="5" cy="6" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="12" cy="19" r="3"/><path d="m7 8 4 8M8 6l9-1m1 2-5 9"/>',
 board:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m6-16v16"/>',
 canvas:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m3 0h2"/>',
 chat:'<path d="M4 4h16v12H9l-5 4V4Z"/><path d="M8 8h8m-8 4h5"/>',
 file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4m-9 4h6m-6 4h5"/>',
 folder:'<path d="M3 7V5h6l2 2h10v12H3V7Z"/>',box:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
 chevron:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m6 9 6 6 6-6"/>',plus:'<path d="M12 5v14M5 12h14"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>', filter:'<path d="M4 6h16M6 12h12m-9 6h6"/><circle cx="9" cy="6" r="1.4" fill="currentColor"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4" cy="6" r=".6"/><circle cx="4" cy="12" r=".6"/><circle cx="4" cy="18" r=".6"/>',
 check:'<path d="m5 12 4 4L19 6"/>', mine:'<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m7.5 12 3 3 6-7"/>',
 exchange:'<path d="M3 8h16m-4-4 4 4-4 4M21 16H5m4-4-4 4 4 4"/>',
 panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
 dots:'<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
 clock:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
 members:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5"/>',
 link:'<path d="m10 13 4-4m-5 6-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 1 2-2a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 0)"/>',
 review:'<path d="m12 3 8 9-8 9-8-9 8-9Z"/>', circle:'<circle cx="12" cy="12" r="8"/>',
 progress:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none"/>',
 done:'<circle cx="12" cy="12" r="8"/><path d="m8 12 3 3 5-6"/>',
 flag:'<path d="M5 21V4m0 1c5-4 8 4 14 0v9c-6 4-9-4-14 0"/>',
 paperclip:'<path d="m8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9"/>',
 arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>', back:'<path d="M19 12H5m6-6-6 6 6 6"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>', upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
 download:'<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',note:'<path d="M4 3h16v12l-6 6H4z"/><path d="M14 21v-6h6M8 8h8m-8 4h5"/>',
 send:'<path d="m3 10 18-7-6 18-4-8-8-3Z"/><path d="m11 13 7-7"/>',
 device:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M9 20h6m-3-3v3"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/>', image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-4 3 2 4-6 4 6"/>',
 hash:'<path d="M10 3 7 21M17 3l-3 18M4 9h16M3 15h16"/>',layers:'<path d="m12 3 10 5-10 5L2 8l10-5Zm-9 10 9 5 9-5"/>',
 bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3h4"/>', edit:'<path d="m5 15 11-11 4 4L9 19l-5 1 1-5Z"/>',
 pin:'<path d="m9 3 9 5-3 2-2 5-6-3 3-4-1-5ZM8 14l-4 7"/>', grow:'<path d="m5 16 5-5 3 3 6-8m-5 0h5v5"/>',
 sprint:'<path d="m13 2-8 11h6l-1 9 9-13h-7l1-7Z"/>'
};
function icon(name, size=18) {
 return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
}

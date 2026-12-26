import {IITC_DRAW_TOOLS_DEFAULT_COLOR} from '@iris/iitc-core';

export const DRAW_TOOLS_LINE_WEIGHT = 4;
export const DRAW_TOOLS_LINE_OPACITY = 0.5;
export const DRAW_TOOLS_CROSSING_COLOR = '#ff4d4d';
export const DRAW_TOOLS_HIGHLIGHT_COLOR = '#ffd84d';

export function getDrawToolsRenderColor(color: string | undefined): string {
  return color && /^#[0-9a-f]{3,8}$/i.test(color) ? color : IITC_DRAW_TOOLS_DEFAULT_COLOR;
}

export function drawToolsMarkerSvg(color: string | undefined): string {
  const markerColor = getDrawToolsRenderColor(color);
  return [
    `<svg viewBox="0 0 25 41" style="fill:${markerColor}" aria-hidden="true" focusable="false">`,
    '<path d="M1.36241844765,18.67488124675 A12.5,12.5 0 1,1 23.63758155235,18.67488124675 L12.5,40.5336158073 Z" style="stroke:none;" />',
    '<path d="M1.80792170975,18.44788599685 A12,12 0 1,1 23.19207829025,18.44788599685 L12.5,39.432271175 Z" style="stroke:#000000; stroke-width:1px; stroke-opacity:0.15; fill:none;" />',
    '<path d="M2.921679865,17.8803978722 A10.75,10.75 0 1,1 22.078320135,17.8803978722 L12.5,36.6789095943 Z" style="stroke:#ffffff; stroke-width:1.5px; stroke-opacity:0.35; fill:none;" />',
    '<path d="M19.86121593215,17.25 L12.5,21.5 L5.13878406785,17.25 L5.13878406785,8.75 L12.5,4.5 L19.86121593215,8.75 Z M7.7368602792,10.25 L17.2631397208,10.25 L12.5,18.5 Z M12.5,13 L7.7368602792,10.25 M12.5,13 L17.2631397208,10.25 M12.5,13 L12.5,18.5 M19.86121593215,17.25 L16.39711431705,15.25 M5.13878406785,17.25 L8.60288568295,15.25 M12.5,4.5 L12.5,8.5" style="stroke:#ffffff; stroke-width:1.25px; stroke-opacity:1; fill:none;" />',
    '</svg>',
  ].join('');
}

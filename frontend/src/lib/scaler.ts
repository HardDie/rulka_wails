// Unity Canvas Scaler, mode "Scale With Screen Size",
// screen match mode "Match Width Or Height" (CanvasScaler.HandleScaleWithScreenSize).

export interface ScalerConfig {
  refWidth: number
  refHeight: number
  // 0 = match width, 1 = match height.
  match: number
}

export interface CanvasSize {
  // Screen px per reference px.
  scale: number
  // Canvas size in reference px.
  width: number
  height: number
}

// Rulka's MainMenuCanvas: 1920x1080, match = 0 (Layout-Spec "Canvas").
export const RULKA_SCALER: ScalerConfig = {refWidth: 1920, refHeight: 1080, match: 0}

// Scale and canvas size for a screen of `width` x `height` px.
// An empty screen keeps the reference size at scale 1.
export function scaleCanvas(width: number, height: number, cfg: ScalerConfig = RULKA_SCALER): CanvasSize {
  if (!(width > 0) || !(height > 0)) {
    return {scale: 1, width: cfg.refWidth, height: cfg.refHeight}
  }
  const logW = Math.log2(width / cfg.refWidth)
  const logH = Math.log2(height / cfg.refHeight)
  const scale = 2 ** (logW + (logH - logW) * cfg.match)
  return {scale, width: width / scale, height: height / scale}
}

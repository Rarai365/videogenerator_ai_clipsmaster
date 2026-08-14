import type { FaceTrackingProvider } from "../types.js";
import type { FaceBox } from "../../types/domain.js";

/**
 * Deterministic centered-subject heuristic with gentle sinusoidal drift, used
 * as a stand-in for a real face-detection model (e.g. a MediaPipe/OpenCV or
 * cloud Vision API adapter implementing the same interface). Good enough to
 * exercise the reframe pipeline end-to-end in local development; production
 * deployments should set FACE_TRACKING_PROVIDER to a real CV-backed adapter.
 */
export class MockFaceTrackingProvider implements FaceTrackingProvider {
  readonly name = "mock";

  async detectFaces(input: {
    videoFilePath: string;
    startMs: number;
    endMs: number;
    sampleFps: number;
  }): Promise<FaceBox[]> {
    const boxes: FaceBox[] = [];
    const stepMs = 1000 / Math.max(input.sampleFps, 1);
    for (let t = input.startMs; t <= input.endMs; t += stepMs) {
      const driftX = 0.5 + 0.03 * Math.sin(t / 4000);
      const driftY = 0.42 + 0.02 * Math.cos(t / 5000);
      boxes.push({
        frameTimestampMs: t,
        x: Math.max(0, driftX - 0.15),
        y: Math.max(0, driftY - 0.2),
        width: 0.3,
        height: 0.4,
        confidence: 0.75,
      });
    }
    return boxes;
  }
}

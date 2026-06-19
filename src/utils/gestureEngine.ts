/**
 * CareSync AI - Patient Gesture Recognition Engine
 * 
 * Defines a modular topology matching MediaPipe Hands' 21 standard coordinates (0-100 space).
 * Supports the 8 core physiological & assistance communication gestures:
 * - Help: ✋ (Active waving / urgent call)
 * - Pain: 😣 (Grimacing posture indicator / thumbs down discomfort)
 * - Water: 🥤 (Hand to mouth tilt)
 * - Emergency: 🚨 (Somatic emergency signal)
 * - Can't Breathe: 🫁/🥵 (Choking / Throat-chest targeting posture)
 * - Nurse: 🧑‍⚕️/🔔 (Single finger up clinical summons)
 * - Yes: 👍 (Thumb up affirmation)
 * - No: 👎 (Thumb down discomfort / rejection)
 * 
 * Provides simulated high-frequency coordinate frame generation and clear interfaces
 * for attaching live MediaPipe (e.g., @mediapipe/hands) or TensorFlow.js models in production.
 */

export type ClinicalGestureType =
  | "Help"
  | "Pain"
  | "Water"
  | "Emergency"
  | "Can't breathe"
  | "Nurse"
  | "Yes"
  | "No";

export interface HandLandmark {
  x: number; // 0 to 100 percentage scale across frame width
  y: number; // 0 to 100 percentage scale across frame height
  z?: number; // depth coefficient for 3D trajectory
}

export interface GestureProfile {
  name: ClinicalGestureType;
  icon: string;
  action: string;
  severity: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  baseConfidence: number;
  description: string;
  landmarks: HandLandmark[]; // MediaPipe Hand Topology landmarks (0 to 20)
}

/**
 * MediaPipe Hands topology map of 21 keypoints:
 * 0: Wrist
 * 1-4: Thumb (CMC, MCP, IP, Tip)
 * 5-8: Index (MCP, PIP, DIP, Tip)
 * 9-12: Middle (MCP, PIP, DIP, Tip)
 * 13-16: Ring (MCP, PIP, DIP, Tip)
 * 17-20: Pinky (MCP, PIP, DIP, Tip)
 */
export const CLINICAL_GESTURES_MAP: Record<ClinicalGestureType, GestureProfile> = {
  "Help": {
    name: "Help",
    icon: "🙋",
    action: "Summon Bedside Support (Priority 2)",
    severity: "YELLOW",
    baseConfidence: 96.4,
    description: "Fully open upright hand posture symbolizing standard assistance calling.",
    landmarks: [
      { x: 50, y: 92 }, // Wrist [0]
      { x: 38, y: 80 }, { x: 28, y: 70 }, { x: 22, y: 58 }, { x: 18, y: 46 }, // Thumb [1-4]
      { x: 42, y: 54 }, { x: 38, y: 38 }, { x: 36, y: 24 }, { x: 34, y: 10 }, // Index [5-8]
      { x: 50, y: 52 }, { x: 50, y: 34 }, { x: 50, y: 20 }, { x: 50, y: 5 },  // Middle [9-12]
      { x: 58, y: 54 }, { x: 62, y: 38 }, { x: 64, y: 24 }, { x: 66, y: 10 }, // Ring [13-16]
      { x: 66, y: 60 }, { x: 74, y: 48 }, { x: 78, y: 36 }, { x: 82, y: 22 }  // Pinky [17-20]
    ]
  },
  "Pain": {
    name: "Pain",
    icon: "😣",
    action: "Assess Comfort Levels & Issue PRN Analgesics",
    severity: "ORANGE",
    baseConfidence: 91.8,
    description: "Hand clenched near face/lips or clutching side, index finger bent tightly.",
    landmarks: [
      { x: 50, y: 82 }, // Wrist
      { x: 44, y: 76 }, { x: 40, y: 72 }, { x: 38, y: 68 }, { x: 36, y: 64 }, // Thumb
      { x: 46, y: 65 }, { x: 40, y: 56 }, { x: 42, y: 50 }, { x: 45, y: 46 }, // Index (curled)
      { x: 50, y: 64 }, { x: 46, y: 54 }, { x: 48, y: 48 }, { x: 51, y: 44 }, // Middle (curled)
      { x: 54, y: 65 }, { x: 50, y: 56 }, { x: 52, y: 50 }, { x: 55, y: 46 }, // Ring (curled)
      { x: 58, y: 68 }, { x: 54, y: 60 }, { x: 56, y: 54 }, { x: 59, y: 50 }  // Pinky (curled)
    ]
  },
  "Water": {
    name: "Water",
    icon: "🥤",
    action: "Assist with Bedside Oral Resus/Hydration Intake",
    severity: "YELLOW",
    baseConfidence: 94.2,
    description: "Curved cup-like hand posture raising towards facial coordinates.",
    landmarks: [
      { x: 64, y: 85 }, // Wrist
      { x: 48, y: 75 }, { x: 38, y: 62 }, { x: 33, y: 48 }, { x: 30, y: 35 }, // Thumb
      { x: 52, y: 60 }, { x: 43, y: 45 }, { x: 37, y: 34 }, { x: 34, y: 22 }, // Index (semi-curved)
      { x: 58, y: 58 }, { x: 49, y: 43 }, { x: 43, y: 32 }, { x: 39, y: 20 }, // Middle (semi-curved)
      { x: 64, y: 60 }, { x: 55, y: 45 }, { x: 49, y: 34 }, { x: 45, y: 22 }, // Ring (semi-curved)
      { x: 70, y: 65 }, { x: 61, y: 50 }, { x: 55, y: 39 }, { x: 51, y: 28 }  // Pinky (semi-curved)
    ]
  },
  "Emergency": {
    name: "Emergency",
    icon: "🚨",
    action: "Trigger Attending Rapid Care Dispatch (STAT)",
    severity: "RED",
    baseConfidence: 98.6,
    description: "Repeated spatiotemporal oscillation/frantic hand wave exceeding boundary frames.",
    landmarks: [
      { x: 50, y: 95 }, // Wrist
      { x: 36, y: 80 }, { x: 26, y: 68 }, { x: 20, y: 55 }, { x: 14, y: 42 }, // Thumb wide
      { x: 38, y: 45 }, { x: 31, y: 26 }, { x: 25, y: 12 }, { x: 20, y: 0 },  // Index extended diagonally
      { x: 48, y: 42 }, { x: 44, y: 22 }, { x: 40, y: 8 },  { x: 36, y: 0 },  // Middle extended diagonally
      { x: 58, y: 44 }, { x: 56, y: 24 }, { x: 54, y: 10 }, { x: 52, y: 2 },  // Ring extended diagonally
      { x: 68, y: 50 }, { x: 72, y: 32 }, { x: 74, y: 18 }, { x: 76, y: 5 }   // Pinky extended diagonally
    ]
  },
  "Can't breathe": {
    name: "Can't breathe",
    icon: "🫁",
    action: "STAT Airways Airflow/Oxygen Ventilation Triage",
    severity: "RED",
    baseConfidence: 97.9,
    description: "Hands gripping towards throat center coordinate, fingers bent or choking posture simulation.",
    landmarks: [
      { x: 52, y: 55 }, // Wrist (Centered on chest/throat height)
      { x: 42, y: 52 }, { x: 34, y: 46 }, { x: 29, y: 40 }, { x: 26, y: 34 }, // Thumb bent toward throat
      { x: 48, y: 36 }, { x: 38, y: 25 }, { x: 29, y: 16 }, { x: 21, y: 10 }, // Index (Clenching inward)
      { x: 53, y: 34 }, { x: 44, y: 23 }, { x: 36, y: 12 }, { x: 28, y: 6 },  // Middle (Clenching inward)
      { x: 58, y: 36 }, { x: 50, y: 25 }, { x: 42, y: 15 }, { x: 34, y: 8 },  // Ring (Clenching inward)
      { x: 63, y: 40 }, { x: 56, y: 30 }, { x: 49, y: 20 }, { x: 42, y: 12 }  // Pinky (Clenching inward)
    ]
  },
  "Nurse": {
    name: "Nurse",
    icon: "🔔",
    action: "Alert Primary Care Nurse on Shift (Bell Trigger)",
    severity: "YELLOW",
    baseConfidence: 95.1,
    description: "Single extended index finger pointing straight up, other fingers folded.",
    landmarks: [
      { x: 50, y: 88 }, // Wrist
      { x: 41, y: 80 }, { x: 36, y: 75 }, { x: 33, y: 72 }, { x: 31, y: 70 }, // Thumb (clenched)
      { x: 46, y: 55 }, { x: 42, y: 36 }, { x: 38, y: 20 }, { x: 34, y: 5 },  // Index (Fully extended straight up)
      { x: 50, y: 58 }, { x: 55, y: 68 }, { x: 53, y: 74 }, { x: 52, y: 78 }, // Middle (curled back)
      { x: 54, y: 62 }, { x: 59, y: 70 }, { x: 57, y: 76 }, { x: 56, y: 79 }, // Ring (curled back)
      { x: 58, y: 66 }, { x: 62, y: 72 }, { x: 60, y: 77 }, { x: 59, y: 80 }  // Pinky (curled back)
    ]
  },
  "Yes": {
    name: "Yes",
    icon: "👍",
    action: "Register Affirmative Answer / Comfortable State",
    severity: "GREEN",
    baseConfidence: 96.8,
    description: "Optimized Thumbs-Up sign, indicating confirmation or subjective comfort status.",
    landmarks: [
      { x: 52, y: 85 }, // Wrist
      { x: 40, y: 70 }, { x: 32, y: 54 }, { x: 28, y: 38 }, { x: 25, y: 20 }, // Thumb pointing strictly UPWARDS
      { x: 48, y: 68 }, { x: 40, y: 72 }, { x: 42, y: 75 }, { x: 45, y: 78 }, // Index (curled tightly into palm)
      { x: 52, y: 66 }, { x: 44, y: 70 }, { x: 46, y: 74 }, { x: 49, y: 76 }, // Middle (curled)
      { x: 56, y: 65 }, { x: 48, y: 68 }, { x: 50, y: 72 }, { x: 53, y: 74 }, // Ring (curled)
      { x: 60, y: 66 }, { x: 52, y: 69 }, { x: 54, y: 73 }, { x: 57, y: 75 }  // Pinky (curled)
    ]
  },
  "No": {
    name: "No",
    icon: "❌",
    action: "Register Rejection or Pain Symptom Warning",
    severity: "YELLOW",
    baseConfidence: 95.7,
    description: "Extended horizontal sweeping hand or fist showing rejection response.",
    landmarks: [
      { x: 50, y: 80 }, // Wrist
      { x: 34, y: 72 }, { x: 26, y: 64 }, { x: 22, y: 55 }, { x: 18, y: 48 }, // Thumb pointing indexward
      { x: 45, y: 60 }, { x: 38, y: 56 }, { x: 32, y: 52 }, { x: 26, y: 48 }, // Index extended horizontally left
      { x: 49, y: 62 }, { x: 42, y: 58 }, { x: 36, y: 54 }, { x: 30, y: 50 }, // Middle extended horizontally left
      { x: 53, y: 64 }, { x: 46, y: 60 }, { x: 40, y: 56 }, { x: 34, y: 52 }, // Ring extended horizontally left
      { x: 57, y: 66 }, { x: 50, y: 62 }, { x: 44, y: 58 }, { x: 38, y: 54 }  // Pinky extended horizontally left
    ]
  }
};

/**
 * Returns a clone of mock standard landmarks with micro-jitters
 * to simulate high fidelity natural coordinate fluctuations.
 */
export function getSimulatedGestureLandmarks(gesture: ClinicalGestureType): HandLandmark[] {
  const profile = CLINICAL_GESTURES_MAP[gesture];
  if (!profile) return Array.from({ length: 21 }, () => ({ x: 50, y: 50 }));

  return profile.landmarks.map((pt) => {
    // Generate organic tremorous motion typical of physiological telemetry inputs (±0.8% threshold)
    const jitterX = (Math.random() - 0.5) * 1.6;
    const jitterY = (Math.random() - 0.5) * 1.6;
    const jitterZ = (Math.random() - 0.5) * 0.1;
    return {
      x: Math.max(2, Math.min(98, +(pt.x + jitterX).toFixed(2))),
      y: Math.max(2, Math.min(98, +(pt.y + jitterY).toFixed(2))),
      z: +(jitterZ).toFixed(3)
    };
  });
}

/**
 * PRODUCTION INTEGRATION INTERFACE BLUEPRINT:
 * 
 * Future developers can hook up real ML inference with MediaPipe or TensorFlow.js using this class block.
 * 
 * Example usage:
 * 
 * ```typescript
 * import { Hands, Results } from '@mediapipe/hands';
 * 
 * export class LiveMediaPipeGestureClassifier {
 *   private hands: Hands;
 * 
 *   constructor() {
 *     this.hands = new Hands({
 *       locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
 *     });
 *     
 *     this.hands.setOptions({
 *       maxNumHands: 1,
 *       modelComplexity: 1,
 *       minDetectionConfidence: 0.7,
 *       minTrackingConfidence: 0.7
 *     });
 * 
 *     this.hands.onResults((results) => this.processResults(results));
 *   }
 * 
 *   public async analyzeFrame(videoElement: HTMLVideoElement) {
 *     await this.hands.send({ image: videoElement });
 *   }
 * 
 *   private processResults(results: Results) {
 *     if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
 *       const landmarks = results.multiHandLandmarks[0]; // array of 21 keypoints {x, y, z}
 *       // Match these landmarks against user custom classification vectors or lightweight neural network
 *       const predictedGesture = this.classifyHandPose(landmarks);
 *       return predictedGesture;
 *     }
 *     return null;
 *   }
 * 
 *   private classifyHandPose(landmarks: any[]): ClinicalGestureType {
 *     // Run customized heuristic distance mapping/cosine-similarity or custom TFJS classifier
 *     // Returns the highest matched ClinicalGestureType, e.g. "Can't breathe" when Index and Thumb curl on throat.
 *     return "Water";
 *   }
 * }
 * ```
 */
export interface IGestureInferenceModel {
  initializeModel(): Promise<boolean>;
  predictGesture(video: HTMLVideoElement): Promise<{
    gesture: ClinicalGestureType;
    confidence: number;
    landmarks: HandLandmark[];
  } | null>;
}

// Seedable Linear Congruential Generator for reproducible clinical data generation
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed ? Math.abs(seed) % 4294967296 : 42;
  }

  // Returns a pseudo-random number in [0, 1)
  next(): number {
    this.state = (this.state * 1664525 + 1013904223) % 4294967296;
    return this.state / 4294967296;
  }

  // Uniform float in [min, max)
  uniform(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  // Choose from an array
  choice<T>(arr: T[]): T {
    const index = Math.floor(this.next() * arr.length);
    return arr[index];
  }
}

export interface CareSyncRow {
  Patient_ID: string;
  Timestamp: string;
  Clinical_Condition_Profile: string;
  Reported_Symptoms: string;
  Heart_Rate_BPM: number;
  SpO2_Percentage: number;
  Respiratory_Rate_BPM: number;
  Systolic_BP_mmHg: number;
  Body_Temperature_C: number;
  Sensor_Artifact_Flag: number;
}

export const CLINICAL_PROFILES = {
  "Stable / Routine Care": {
    weight: 0.65,
    hr: [60, 90],
    spo2: [96, 100],
    rr: [12, 18],
    sbp: [110, 130],
    temp: [36.5, 37.3],
    symptoms: "None / Mild resting discomfort",
    artifact_prob: 0.05
  },
  "Septic Shock (Time-to-Crash Profile)": {
    weight: 0.10,
    hr: [105, 140],
    spo2: [88, 94],
    rr: [22, 32],
    sbp: [70, 95],
    temp: [38.5, 40.1],
    symptoms: "High fever, altered mental status, severe chills, tachypnea",
    artifact_prob: 0.02
  },
  "Acute Respiratory Distress / Hypoxia": {
    weight: 0.12,
    hr: [95, 130],
    spo2: [75, 89],
    rr: [25, 38],
    sbp: [120, 145],
    temp: [36.2, 37.5],
    symptoms: "Shortness of breath, intercostal retractions, cyanosis, gasping",
    artifact_prob: 0.04
  },
  "Hypertensive Crisis / Arrhythmia Risk": {
    weight: 0.08,
    hr: [110, 160],
    spo2: [95, 99],
    rr: [16, 24],
    sbp: [180, 220],
    temp: [36.6, 37.2],
    symptoms: "Severe headache, chest pain, palpitations, blurred vision",
    artifact_prob: 0.03
  },
  "Sensor Disconnect Artifact (False Alarm)": {
    weight: 0.05,
    hr: [30, 40],
    spo2: [50, 60],
    rr: [4, 8],
    sbp: [50, 70],
    temp: [36.4, 37.0],
    symptoms: "Patient moving aggressively, thrashing, turning in bed",
    artifact_prob: 0.95
  }
};

/**
 * Generates the full 15,000 Patient Cohort mimicking the exact python implementation.
 * Performs weighted profile selection and continuous vital value distributions within limits.
 */
export function generateCareSyncCohort(count: number = 15000, seed: number = 42): CareSyncRow[] {
  const rng = new SeededRandom(seed);
  const profiles = Object.keys(CLINICAL_PROFILES) as Array<keyof typeof CLINICAL_PROFILES>;
  const weights = profiles.map(p => CLINICAL_PROFILES[p].weight);

  // Pre-calculate cumulative probability bounds for weighted selection
  const cumulativeWeights: number[] = [];
  let cumulativeValue = 0;
  for (const w of weights) {
    cumulativeValue += w;
    cumulativeWeights.push(cumulativeValue);
  }

  const selectProfile = (): keyof typeof CLINICAL_PROFILES => {
    const r = rng.next();
    for (let j = 0; j < cumulativeWeights.length; j++) {
      if (r < cumulativeWeights[j]) {
        return profiles[j];
      }
    }
    return profiles[profiles.length - 1];
  };

  const rows: CareSyncRow[] = [];
  const baseTime = new Date();

  for (let i = 0; i < count; i++) {
    // Replicate ID generation: "PAT-" + random int 10000 to 99999
    // To match python we use rng to generate a random 5-digit number
    const randInt = Math.floor(rng.uniform(10000, 100000));
    const patientId = `PAT-${randInt}`;
    
    const profileKey = selectProfile();
    const limits = CLINICAL_PROFILES[profileKey];

    let hr = Math.floor(rng.uniform(limits.hr[0], limits.hr[1]));
    let spo2 = Math.round(rng.uniform(limits.spo2[0], limits.spo2[1]) * 10) / 10;
    const rr = Math.floor(rng.uniform(limits.rr[0], limits.rr[1]));
    const sbp = Math.floor(rng.uniform(limits.sbp[0], limits.sbp[1]));
    const temp = Math.round(rng.uniform(limits.temp[0], limits.temp[1]) * 10) / 10;

    const isArtifact = rng.next() < limits.artifact_prob;
    let artifactFlag = isArtifact ? 1 : 0;

    if (isArtifact && profileKey === "Sensor Disconnect Artifact (False Alarm)") {
      // Simulate extreme technical drop errors instead of true flatline
      hr = rng.choice([0, 199, 40]);
      spo2 = rng.choice([0, 100]);
    }

    // Timestamp drift for temporal scrubbing feature: datetime.now() - 2 mins * i
    const itemTime = new Date(baseTime.getTime() - i * 2 * 60000);
    const dateFormatted = itemTime.toISOString().replace("T", " ").substring(0, 19);

    rows.push({
      Patient_ID: patientId,
      Timestamp: dateFormatted,
      Clinical_Condition_Profile: profileKey,
      Reported_Symptoms: limits.symptoms,
      Heart_Rate_BPM: hr,
      SpO2_Percentage: spo2,
      Respiratory_Rate_BPM: rr,
      Systolic_BP_mmHg: sbp,
      Body_Temperature_C: temp,
      Sensor_Artifact_Flag: artifactFlag
    });
  }

  return rows;
}

/**
 * Class to convert clinical CareSync rows back to standard CSV string content.
 */
export function convertToCSV(data: CareSyncRow[]): string {
  const headers = [
    "Patient_ID",
    "Timestamp",
    "Clinical_Condition_Profile",
    "Reported_Symptoms",
    "Heart_Rate_BPM",
    "SpO2_Percentage",
    "Respiratory_Rate_BPM",
    "Systolic_BP_mmHg",
    "Body_Temperature_C",
    "Sensor_Artifact_Flag"
  ];

  const csvContent = [
    headers.join(","),
    ...data.map(row => {
      const escapedProfile = `"${row.Clinical_Condition_Profile.replace(/"/g, '""')}"`;
      const escapedSymptoms = `"${row.Reported_Symptoms.replace(/"/g, '""')}"`;
      return [
        row.Patient_ID,
        row.Timestamp,
        escapedProfile,
        escapedSymptoms,
        row.Heart_Rate_BPM,
        row.SpO2_Percentage,
        row.Respiratory_Rate_BPM,
        row.Systolic_BP_mmHg,
        row.Body_Temperature_C,
        row.Sensor_Artifact_Flag
      ].join(",");
    })
  ].join("\n");

  return csvContent;
}

/**
 * Triggers a download of the CSV data in browser
 */
export function downloadCSV(data: CareSyncRow[], filename: string = "caresync_15k_patients.csv") {
  const csvStr = convertToCSV(data);
  const blob = new Blob([csvStr], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

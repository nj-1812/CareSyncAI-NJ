import numpy as np
from typing import List, Tuple

class NoiseCleanFilter:
    """
    Advanced filter using rolling statistical analysis to distinguish between
    rapid physiological decay and sensor motion artifacts / detached probes (leads off).
    """
    def __init__(self, window_size: int = 10, variance_threshold: float = 15.0):
        self.window_size = window_size
        self.variance_threshold = variance_threshold

    def is_artifact(self, history: List[float], current_val: float) -> Tuple[bool, str]:
        """
        Determines if the current readings represent sensor noise/artifacts.
        Returns (is_noise, reason)
        """
        if len(history) < 3:
            return False, "Insufficient history"

        # Check for absolute bounds indicative of sensor drop/probe disconnect
        if current_val <= 0 or current_val > 300:
            return True, "Probe disconnected/leads-off threshold exceeded"

        # Calculate rapid instantaneous rate of change (first difference)
        last_val = history[-1]
        rate_of_change = abs(current_val - last_val)

        # Heart rate cannot physically double or halve in 1 second
        if rate_of_change > 45.0:
            return True, f"Physiologically impossible rate change ({rate_of_change:.1f} units/s)"

        # Standard deviation of rolling history to examine signal jitter
        recent_window = list(history[-self.window_size:]) + [current_val]
        std_dev = float(np.std(recent_window))
        variance = float(np.var(recent_window))

        # Check for flatlining vs high-frequency jitter
        if std_dev < 1e-4 and current_val > 0:
            return True, "Sensor flatlined/static artifact"

        if variance > self.variance_threshold * 8:
            return True, f"High rolling variance ({variance:.2f}) indicates motion artifact/shivering"

        return False, "Clean physiological signal"

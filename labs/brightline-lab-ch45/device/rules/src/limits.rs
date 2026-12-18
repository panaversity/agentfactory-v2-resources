//! Task 1: the cold room's limits, written once in device/cold-room.yaml.
use serde::Deserialize;

/// What an actuator is set to. Only the compressor has `Full`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Setting {
    Off,
    On,
    Full,
}

impl Setting {
    pub fn name(self) -> &'static str {
        match self {
            Setting::Off => "off",
            Setting::On => "on",
            Setting::Full => "full",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Range { pub min_c: f64, pub max_c: f64 }

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CompressorLimits { pub full_above_c: f64, pub release_below_c: f64, pub no_off_above_c: f64 }

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DoorAlarm { pub after_s: u32, pub every_s: u32, pub buzzer_max_s: u32 }

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StockAtRisk { pub above_c: f64, pub for_s: u32 }

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Readings { pub every_s: u32, pub stale_after_s: u32, pub plausible_min_c: f64, pub plausible_max_c: f64 }

/// The value each actuator goes to in a state (safe or stop).
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Outputs { pub compressor: Setting, pub fan: Setting, pub buzzer: Setting }

/// Every limit is required: serde refuses a file with one missing, and an unknown key too, so a typo never becomes a default.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Limits {
    pub target_range: Range,
    pub compressor: CompressorLimits,
    pub door_alarm: DoorAlarm,
    pub stock_at_risk: StockAtRisk,
    pub readings: Readings,
    pub safe_state: Outputs,
    pub stop_state: Outputs,
    /// Lab 42: what the reference file says besides the limits (the device's name, what it measures, what can be
    /// adjusted). The rules never read it; scripts/cold-room-reference.mjs copies it into the reference file.
    #[serde(default)]
    pub describe: Option<serde_yaml_ng::Value>,
}

impl Limits {
    /// Load the limits from the file's text (the board reads the file; the rules never do).
    /// Refuses to start, with the reason, if a limit is missing or two limits disagree.
    pub fn from_yaml(text: &str) -> Result<Limits, String> {
        let l: Limits = serde_yaml_ng::from_str(text).map_err(|e| format!("refusing to start: the limits file does not load: {e}"))?;
        l.check()?;
        Ok(l)
    }

    pub(crate) fn check(&self) -> Result<(), String> {
        let c = &self.compressor;
        let r = &self.target_range;
        let mut bad = Vec::new();
        if r.min_c >= r.max_c {
            bad.push(format!("the target range's low end ({:.1} °C) is not below its high end ({:.1} °C)", r.min_c, r.max_c));
        }
        if c.release_below_c >= c.full_above_c {
            bad.push(format!("the release temperature ({:.1} °C) is not below the run-at-full temperature ({:.1} °C): the compressor would never be released", c.release_below_c, c.full_above_c));
        }
        if c.release_below_c <= r.min_c {
            bad.push(format!("the release temperature ({:.1} °C) is not above the range's low end ({:.1} °C)", c.release_below_c, r.min_c));
        }
        if r.max_c > c.full_above_c {
            bad.push(format!("the target range goes up to {:.1} °C, but the compressor runs at full above {:.1} °C: the room could never settle there", r.max_c, c.full_above_c));
        }
        if c.no_off_above_c > c.full_above_c {
            bad.push(format!("'off' is allowed up to {:.1} °C, above the run-at-full temperature ({:.1} °C)", c.no_off_above_c, c.full_above_c));
        }
        if self.stock_at_risk.above_c <= r.max_c {
            bad.push(format!("stock is at risk at {:.1} °C, inside the target range (up to {:.1} °C)", self.stock_at_risk.above_c, r.max_c));
        }
        let rd = &self.readings;
        if rd.stale_after_s <= rd.every_s {
            bad.push(format!("a reading is stale after {} s, but one comes only every {} s", rd.stale_after_s, rd.every_s));
        }
        if !(rd.plausible_min_c < r.min_c && rd.plausible_max_c > self.stock_at_risk.above_c) {
            bad.push(format!("the sensor's plausible range ({:.1} to {:.1} °C) does not cover the room's limits", rd.plausible_min_c, rd.plausible_max_c));
        }
        let d = &self.door_alarm;
        if d.after_s == 0 || d.every_s == 0 || d.buzzer_max_s == 0 || d.buzzer_max_s >= d.every_s {
            bad.push(format!("the door alarm's times disagree: after {} s, every {} s, at most {} s of sound", d.after_s, d.every_s, d.buzzer_max_s));
        }
        for (name, o) in [("safe", &self.safe_state), ("stop", &self.stop_state)] {
            if o.compressor == Setting::Off {
                bad.push(format!("the {name} state switches the compressor off: it must keep cooling"));
            }
            if o.fan == Setting::Full || o.buzzer == Setting::Full {
                bad.push(format!("the {name} state sets the fan or buzzer to 'full', which they do not have"));
            }
        }
        if bad.is_empty() { Ok(()) } else { Err(format!("refusing to start: {}", bad.join("; "))) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const GOOD: &str = include_str!("../../cold-room.yaml");

    #[test]
    fn the_cold_room_file_loads() {
        let l = Limits::from_yaml(GOOD).unwrap();
        assert_eq!(l.compressor.full_above_c, 5.0);
        assert_eq!(l.stop_state.fan, Setting::Off);
    }

    #[test]
    fn release_above_full_is_refused_with_both_values() {
        let e = Limits::from_yaml(&GOOD.replace("release_below_c: 4.0", "release_below_c: 5.5")).unwrap_err();
        assert!(e.contains("5.5") && e.contains("5.0"), "{e}");
    }

    #[test]
    fn a_missing_or_unknown_key_is_refused() {
        assert!(Limits::from_yaml(&GOOD.replace("stale_after_s: 180, ", "")).is_err());
        assert!(Limits::from_yaml(&GOOD.replace("stale_after_s", "stale_after")).is_err());
    }

    #[test]
    fn a_range_above_run_at_full_is_refused() {
        let e = Limits::from_yaml(&GOOD.replace("max_c: 5.0", "max_c: 6.0")).unwrap_err();
        assert!(e.contains("6.0") && e.contains("5.0"), "{e}");
    }

    #[test]
    fn a_stop_state_that_switches_the_compressor_off_is_refused() {
        let bad = GOOD.replace(r#"stop_state: { compressor: "on""#, r#"stop_state: { compressor: "off""#);
        assert!(Limits::from_yaml(&bad).is_err());
    }
}

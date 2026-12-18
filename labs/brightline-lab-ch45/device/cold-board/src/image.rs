//! A firmware image of the cold-room board (firmware/cold-room-<version>.json), and what the firmware in it does with
//! the temperature sensor. This is the simulation's stand-in for compiled code: the board "runs" an image by asking it
//! what it reads. Do not change this file: it is how each version behaves, bugs and all.
use serde_json::Value;

#[derive(Clone, Debug, PartialEq)]
pub struct Image {
    pub board: String,
    pub version: String,
    pub size_bytes: u64,
    pub free_at_start_bytes: u64,
    pub thermo: String,
    pub read_temperature: String,
    /// The image file's exact bytes: what a signature is made over.
    pub bytes: Vec<u8>,
}

impl Image {
    pub fn from_bytes(bytes: &[u8]) -> Result<Image, String> {
        let v: Value = serde_json::from_slice(bytes).map_err(|e| format!("not a firmware image: {e}"))?;
        let s = |p: &str| v.pointer(p).and_then(Value::as_str).map(str::to_string).ok_or_else(|| format!("the image has no {p}"));
        let n = |p: &str| v.pointer(p).and_then(Value::as_u64).ok_or_else(|| format!("the image has no {p}"));
        let image = Image {
            board: s("/board")?,
            version: s("/version")?,
            size_bytes: n("/size_bytes")?,
            free_at_start_bytes: n("/free_at_start_bytes")?,
            thermo: s("/libraries/thermo")?,
            read_temperature: s("/code/read_temperature")?,
            bytes: bytes.to_vec(),
        };
        version(&image.version)?;
        Ok(image)
    }

    pub fn from_file(path: &std::path::Path) -> Result<Image, String> {
        Image::from_bytes(&std::fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?)
    }

    /// The version as numbers, to compare: "1.3.2" -> (1, 3, 2).
    pub fn version(&self) -> (u32, u32, u32) {
        version(&self.version).expect("checked when the image was read")
    }

    /// What this firmware reads when the sensor is at `sensor_c` °C. The thermo library's read() returns °C up to
    /// 2.x; from 3.0 it returns the sensor's own unit, °F, unless the code asks for `.celsius()` (thermo's release
    /// notes, in firmware/README.md). Rounded to 0.1, as the firmware reports it.
    pub fn read_temperature(&self, sensor_c: f64) -> f64 {
        let major: u32 = self.thermo.split('.').next().and_then(|m| m.parse().ok()).unwrap_or(0);
        let value = if major >= 3 && !self.read_temperature.contains(".celsius()") { sensor_c * 9.0 / 5.0 + 32.0 } else { sensor_c };
        (value * 10.0).round() / 10.0
    }
}

pub fn version(v: &str) -> Result<(u32, u32, u32), String> {
    let p: Vec<u32> = v.split('.').map(|x| x.parse().map_err(|_| format!("{v:?} is not a version like 1.3.2"))).collect::<Result<_, _>>()?;
    match p[..] {
        [a, b, c] => Ok((a, b, c)),
        _ => Err(format!("{v:?} is not a version like 1.3.2")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn image(thermo: &str, read: &str) -> Image {
        let text = format!(
            r#"{{"board":"cold-room-board","version":"9.9.9","size_bytes":1,"free_at_start_bytes":1,"libraries":{{"thermo":"{thermo}"}},"code":{{"read_temperature":"{read}"}}}}"#
        );
        Image::from_bytes(text.as_bytes()).unwrap()
    }

    #[test]
    fn thermo_2_reads_celsius_and_3_reads_fahrenheit_unless_asked() {
        assert_eq!(image("2.4.1", "thermo::read(&sensor)").read_temperature(3.4), 3.4);
        assert_eq!(image("3.0.0", "thermo::read(&sensor)").read_temperature(3.4), 38.1);
        assert_eq!(image("3.0.0", "thermo::read(&sensor).celsius()").read_temperature(3.4), 3.4);
    }
}

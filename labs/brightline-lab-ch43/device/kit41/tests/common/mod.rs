// Shared by the kit's tests. The kit may read files; device/rules may not.
#![allow(dead_code)]
use rules::{Action, Event, Limits, Part, Setting, State, step};

pub fn read(rel: &str) -> String {
    let path = format!("{}/{}", env!("CARGO_MANIFEST_DIR"), rel);
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("could not read {path}: {e}"))
}

/// The learner's own limits file, device/cold-room.yaml.
pub fn limits() -> Limits {
    Limits::from_yaml(&read("../cold-room.yaml")).expect("device/cold-room.yaml loads (Task 1)")
}

pub fn reading(at: u32, celsius: f64) -> Event {
    Event::Reading { at, taken_at: at, celsius }
}

pub fn command(at: u32, id: &str, part: Part, value: Setting) -> Event {
    Event::Command { at, id: id.to_string(), part, value }
}

/// Feed events in order, from a state; return the last state and every action.
pub fn run(l: &Limits, mut s: State, events: &[Event]) -> (State, Vec<Action>) {
    let mut all = Vec::new();
    for e in events {
        let (next, actions) = step(l, &s, e);
        s = next;
        all.extend(actions);
    }
    (s, all)
}

pub fn refusal(actions: &[Action], id: &str) -> Option<String> {
    actions.iter().find_map(|a| match a {
        Action::Refuse { id: i, reason } if i == id => Some(reason.clone()),
        _ => None,
    })
}

pub fn sets(actions: &[Action], part: Part) -> Vec<Setting> {
    actions
        .iter()
        .filter_map(|a| match a {
            Action::Set { part: p, value, .. } if *p == part => Some(*value),
            _ => None,
        })
        .collect()
}

pub fn faults(actions: &[Action]) -> usize {
    actions.iter().filter(|a| matches!(a, Action::Fault { .. })).count()
}

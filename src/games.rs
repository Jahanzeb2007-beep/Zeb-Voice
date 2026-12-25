//! Lucky Spin, Royal 777 and Candy Blast odds. Test alone: rustc --test src/games.rs
//! 15 weekly tables. Every table returns exactly 95% over time; only the mix changes.
//! The table in use is sent to the app so players can read it.

/// Wealth level 2: total coins a user has gifted.
pub const NEED_SPENT: u64 = 100_000;
pub const NEED_TEXT: &str = "Wealth Level 2 required to play games";
pub const MIN_BET: u64 = 100;
pub const MAX_BET: u64 = 100_000;
const RTP: u64 = 9_500; // out of 10,000

pub fn exempt(role: &str) -> bool { matches!(role, "official" | "game_owner" | "game_cs") }
pub fn week(now_ms: u64) -> u64 { now_ms / 604_800_000 % 15 }

/// (multiplier, chance out of 10,000)
pub fn table(game: &str, week: u64) -> Option<Vec<(u64, u64)>> {
    let w = week % 15;
    let (a, b, c) = ((w * 7) % 15, (w * 4) % 15, (w * 11) % 15);
    let (hit, mut high) = match game {
        "spin" => (5800 + 40 * a, vec![(5, 220 + 10 * b), (10, 80 + 4 * c), (20, 15 + w % 6)]),
        "slots" => (5800 + 50 * a, vec![(5, 200 + 8 * b), (10, 60 + 3 * c), (50, 8 + w % 5)]),
        "candy" => (5800 + 50 * a, vec![(3, 300 + 20 * b), (5, 100 + 8 * c), (10, 30 + 3 * a), (25, 5 + w % 5)]),
        _ => return None,
    };
    let sum: u64 = high.iter().map(|(_, p)| p).sum();
    let extra: u64 = high.iter().map(|(m, p)| (m - 1) * p).sum();
    let two = RTP - hit - extra;
    let mut t = vec![(0, 10_000 - hit), (1, hit - sum - two), (2, two)];
    t.append(&mut high);
    Some(t)
}

/// `random` must be uniform. Values that would bias the draw return None (draw again).
pub fn draw(table: &[(u64, u64)], random: u32) -> Option<u64> {
    if random >= u32::MAX / 10_000 * 10_000 { return None; }
    let mut n = (random % 10_000) as u64;
    for &(m, p) in table {
        if n < p { return Some(m); }
        n -= p;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_tables_are_exact() {
        for game in ["spin", "slots", "candy"] {
            for w in 0..15 {
                let t = table(game, w).unwrap();
                assert_eq!(t.iter().map(|x| x.1).sum::<u64>(), 10_000, "{game} {w}");
                assert_eq!(t.iter().map(|x| x.0 * x.1).sum::<u64>(), RTP, "{game} {w}");
                // Every outcome must really come out as often as published.
                for &(m, p) in &t {
                    let got = (0..10_000).filter(|&r| draw(&t, r) == Some(m)).count() as u64;
                    assert_eq!(got, p, "{game} week {w} x{m}");
                }
                println!("{game:5} week {:2}: {:?}", w + 1, t);
            }
        }
    }
    #[test]
    fn rules() {
        assert_eq!((week(0), week(15 * 604_800_000)), (0, 0));
        assert!(exempt("official") && !exempt("seller") && !exempt(""));
        assert_eq!(draw(&table("spin", 0).unwrap(), u32::MAX), None);
    }
}

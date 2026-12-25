//! Frame shop rules. Plain Rust, so it can be tested alone: rustc --test src/store.rs

pub const DAY: u64 = 86_400_000;
pub const MONTH_PRICE: u64 = 90_000;
pub const LIFE_PRICE: u64 = 150_000;
/// Country frames and their 7 day price.
pub const COUNTRY: [(&str, u64); 13] = [
    ("bhutan", 10_000), ("nepal", 11_000), ("indonesia1", 12_000), ("indonesia2", 13_000),
    ("malaysia", 14_000), ("indonesia3", 15_000), ("turkey", 16_000), ("china", 17_000),
    ("india", 18_000), ("uk", 18_000), ("usa", 19_000), ("saudi", 20_000), ("pakistan", 20_000),
];

pub fn svip_level(id: &str) -> Option<u64> {
    match id { "svip1" => Some(1), "svip2" => Some(2), "svip3" => Some(3), _ => None }
}

/// `until` is None if never bought, Some(0) for lifetime, else the expiry time in ms.
pub fn owns(id: &str, until: Option<u64>, svip: u64, now: u64) -> bool {
    match svip_level(id) {
        Some(need) => svip >= need,
        None => matches!(until, Some(t) if t == 0 || t > now),
    }
}

/// Returns (coins left, new expiry).
pub fn buy(coins: u64, until: Option<u64>, id: &str, plan: &str, now: u64) -> Result<(u64, u64), &'static str> {
    let Some(&(_, week)) = COUNTRY.iter().find(|c| c.0 == id) else { return Err("This frame cannot be bought") };
    let (price, days) = match plan { "7" => (week, 7), "30" => (MONTH_PRICE, 30), "life" => (LIFE_PRICE, 0), _ => return Err("Choose a plan") };
    if until == Some(0) { return Err("You already own it for life") }
    let left = coins.checked_sub(price).ok_or("Not enough coins")?;
    Ok((left, if days == 0 { 0 } else { until.unwrap_or(0).max(now) + days * DAY }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn buying() {
        assert_eq!(buy(100_000, None, "bhutan", "7", 5), Ok((90_000, 5 + 7 * DAY)));
        assert_eq!(buy(100_000, Some(9 * DAY), "nepal", "30", DAY), Ok((10_000, 39 * DAY)));
        assert_eq!(buy(150_000, None, "uk", "life", 5), Ok((0, 0)));
        assert!(buy(149_999, None, "uk", "life", 5).is_err());
        assert!(buy(999_999, Some(0), "uk", "7", 5).is_err());
        assert!(buy(999_999, None, "svip1", "life", 5).is_err());
    }
    #[test]
    fn owning() {
        assert!(owns("uk", Some(0), 0, 10) && owns("uk", Some(11), 0, 10));
        assert!(!owns("uk", Some(10), 0, 10) && !owns("uk", None, 3, 10));
        assert!(owns("svip2", None, 3, 10) && !owns("svip3", None, 2, 10));
    }
}

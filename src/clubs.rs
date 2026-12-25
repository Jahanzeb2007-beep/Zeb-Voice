//! Club levels and club roles. Test alone: rustc --test src/clubs.rs

pub const MAX_LEVEL: u64 = 100;
/// Total gifting a club needs to reach a level: 100K x (level - 1) cubed.
pub fn need(level: u64) -> u64 { 100_000 * level.saturating_sub(1).pow(3) }
pub fn level(total: u64) -> u64 { (1..=MAX_LEVEL).rev().find(|l| total >= need(*l)).unwrap_or(1) }

/// Higher power may remove lower from the mic.
pub fn power(role: &str) -> u8 { match role { "owner" => 3, "deputy" => 2, "admin" => 1, _ => 0 } }

/// At most 5 admins. One Deputy Owner, only from level 10.
pub fn can_appoint(role: &str, level: u64, admins: usize, has_deputy: bool) -> Result<(), &'static str> {
    match role {
        "admin" if admins >= 5 => Err("A club can have only 5 admins"),
        "deputy" if level < 10 => Err("Deputy Owner opens at club level 10"),
        "deputy" if has_deputy => Err("This club already has a Deputy Owner"),
        "admin" | "deputy" => Ok(()),
        _ => Err("Choose a role"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rules() {
        assert_eq!((level(0), level(99_999), level(100_000), level(u64::MAX)), (1, 1, 2, 100));
        assert!(can_appoint("admin", 1, 4, false).is_ok() && can_appoint("admin", 1, 5, false).is_err());
        assert!(can_appoint("deputy", 9, 0, false).is_err() && can_appoint("deputy", 10, 0, false).is_ok() && can_appoint("deputy", 10, 0, true).is_err());
    }
}

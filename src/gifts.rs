//! Gifts are free for now. Ids must match mobile/gifts.ts. Test alone: rustc --test src/gifts.rs
pub fn price(id: u64) -> Option<u64> {
    (id < 101).then_some(0)
}

/// Timer and trophy points while gifts are free: Basic 10, Classic 100, Premium 1000, Luxury 5000, Royal 20000.
pub fn points(id: u64) -> u64 {
    const TAB: &[u8; 101] = b"22222122112211211122101011001100010000103333333333333333333333333222121111122111222223222232312444444";
    TAB.get(id as usize).map_or(0, |t| [10, 100, 1000, 5_000, 20_000][(t - b'0') as usize])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn prices() {
        assert_eq!(price(0), Some(0));
        assert_eq!(price(100), Some(0));
        assert_eq!(price(101), None);
    }
}

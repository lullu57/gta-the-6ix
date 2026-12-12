use exact_game::*;

// the web adapter splits throttle and pitch, so never sample the same stick twice.
pub fn stick(keys: Stick) -> Stick {
    if cfg!(target_arch = "wasm32") {
        keys
    } else {
        keys.or_pad(Pad::Left)
    }
}

#[derive(Default)]
pub struct Controls {
    axis: Vec2,
    pub pitch: f32,
    pub brake: bool,
    pub throttle: Option<f32>,
}

impl Controls {
    // deck/controllers.js sends one complete snapshot per change. an empty
    // throttle field leaves the lever at its last position, like keyboard flight.
    pub fn read(frame: &str) -> Self {
        if frame.is_empty() {
            return Self::default();
        }
        let mut fields = frame.split(',');
        let mut next = || {
            fields
                .next()?
                .parse::<f32>()
                .ok()
                .filter(|v| v.is_finite())
                .map(|v| v.clamp(-1., 1.))
        };
        let (Some(x), Some(y), Some(pitch), Some(brake)) = (next(), next(), next(), next()) else {
            return Self::default();
        };
        Self {
            axis: Vec2::new(x, y),
            pitch,
            brake: brake > 0.,
            throttle: next().map(|v| v.max(0.)),
        }
    }

    pub fn axes(&self, keys: Vec2) -> Vec2 {
        Vec2::new(
            if keys.x != 0. { keys.x } else { self.axis.x },
            if keys.y != 0. { keys.y } else { self.axis.y },
        )
    }
}

use super::airspace;
use exact_game::*;
use std::f32::consts::FRAC_PI_2;

const ROTATE: f32 = 23.;
const STALL: f32 = 17.;
const CRUISE: f32 = 320.;
const CEILING: f32 = 720.;
const STRIP_Z: f32 = -155.;
const NORTH: f32 = -2550.;
const SOUTH: f32 = 2350.;
const EAST: f32 = -2200.;
const WEST: f32 = 950.;

// these discriminants are the flight states published to the web instruments.
#[derive(Clone, Copy, Default, PartialEq, Data)]
enum Phase {
    #[default]
    Ready,
    Rolling,
    Airborne,
    Stalled,
    Landed,
    Crashed,
}

#[derive(Resource)]
pub(super) struct Flight {
    active: bool,
    phase: Phase,
    position: Vec2,
    altitude: f32,
    heading: f32,
    pitch: f32,
    bank: f32,
    speed: f32,
    throttle: f32,
    vertical: f32,
    departure: bool,
    return_turn: f32,
}

impl Default for Flight {
    fn default() -> Self {
        Self {
            active: false,
            phase: Phase::Ready,
            position: Vec2::new(1440., STRIP_Z),
            altitude: 0.,
            heading: -FRAC_PI_2,
            pitch: 0.,
            bank: 0.,
            speed: 0.,
            throttle: 0.,
            vertical: 0.,
            departure: false,
            return_turn: 0.,
        }
    }
}

// the island is generated at runtime, outside the downtown elevation grid.
fn roof(x: f32, z: f32) -> f32 {
    if (1335. ..=1349.).contains(&x) && (-256. ..=-242.).contains(&z) {
        return 35.;
    }
    if (1319. ..=1365.).contains(&x) && (-263. ..=-235.).contains(&z) {
        return 9.;
    }
    if (987. ..=1301.).contains(&x) && (-283. ..=-249.).contains(&z) && (x - 987.) % 64. <= 58. {
        return 12.;
    }
    airspace::roof(x, z)
}

// the ground simulation is frozen while flying, including the parked car and props.
pub(super) fn tick(w: &mut World, input: &Input) -> bool {
    let active = w.resource::<Flight>().active;
    let toggle = input.pressed("plane");
    if !active && !toggle {
        return false;
    }
    let dt = w.dt();
    let mut flight = w.resource_mut::<Flight>();
    if toggle || input.pressed("relaunch") {
        *flight = Flight {
            active: active != toggle,
            ..Flight::default()
        };
    } else if input.pressed("approach") {
        *flight = Flight {
            active: true,
            phase: Phase::Airborne,
            position: Vec2::new(2170., STRIP_Z),
            altitude: 82.,
            speed: 26.,
            pitch: -0.095,
            vertical: -2.47,
            throttle: 0.29,
            ..Flight::default()
        };
    } else {
        let mut drive = input.stick("drive");
        let climb = input.held("climb");
        let descend = input.held("descend");
        // arrows also feed the driving stick. pitch must not change throttle.
        if climb || descend {
            drive.y = 0.;
        }
        let pitch = u8::from(climb) as f32 - u8::from(descend) as f32;
        if flight.phase == Phase::Crashed
            || (flight.speed == 0. && flight.throttle == 0. && drive.y <= 0.)
        {
            return true;
        }
        flight.step(drive, pitch, input.held("brake"), dt);
    }
    let pose = flight.pose();
    w.publish("flight", pose);
    true
}

impl Flight {
    fn pose(&self) -> String {
        if !self.active {
            return String::new();
        }
        format!(
            "{:.3},{:.3},{:.3},{:.5},{:.5},{:.5},{:.3},{:.4},{:.3},{},{}",
            self.position.x,
            self.altitude,
            self.position.y,
            self.heading,
            self.pitch,
            self.bank,
            self.speed,
            self.throttle,
            self.vertical,
            self.phase as u8,
            u8::from(self.return_turn != 0.)
        )
    }

    fn forward(&self) -> Vec2 {
        Vec2::new(math::sin(self.heading), -math::cos(self.heading))
    }

    fn over_strip(&self) -> bool {
        (740.0..=1500.0).contains(&self.position.x) && (self.position.y - STRIP_Z).abs() <= 23.
    }

    fn stop(&mut self, phase: Phase) {
        self.phase = phase;
        self.speed = 0.;
        self.vertical = 0.;
        self.throttle = 0.;
        self.return_turn = 0.;
    }

    fn step(&mut self, drive: Vec2, elevator: f32, brake: bool, dt: f32) {
        self.throttle = (self.throttle + drive.y * dt * 0.72).clamp(0., 1.);
        match self.phase {
            Phase::Ready | Phase::Rolling | Phase::Landed => self.roll(drive.x, brake, dt),
            Phase::Airborne | Phase::Stalled => self.fly(drive.x, elevator, brake, dt),
            Phase::Crashed => {}
        }
    }

    fn roll(&mut self, steer: f32, brake: bool, dt: f32) {
        if brake {
            self.throttle = 0.;
        }
        let drag = 0.48 + 0.0023 * self.speed * self.speed;
        let acceleration = if brake {
            -9.5
        } else {
            6.6 * self.throttle - drag
        };
        self.speed = (self.speed + acceleration * dt).max(0.);
        self.heading += steer * (self.speed * 0.045).min(0.43) * dt;
        self.position += self.forward() * self.speed * dt;
        if !self.over_strip() {
            self.stop(Phase::Crashed);
        } else if self.speed >= ROTATE && self.throttle > 0.55 {
            self.phase = Phase::Airborne;
            self.departure = true;
        } else if self.phase != Phase::Landed {
            self.phase = if self.speed > 0. {
                Phase::Rolling
            } else {
                Phase::Ready
            };
        }
    }

    // reserve enough space for the bank to build and the entire turn radius.
    // lock the side of the turn until inbound, even at a head-on approach.
    fn guard_airspace(&mut self) {
        let p = self.position;
        let forward = self.forward();
        let home = Vec2::new((NORTH + SOUTH) * 0.5, (EAST + WEST) * 0.5) - p;
        if self.return_turn != 0. {
            if home.normalize_or_zero().dot(forward) > 0.94 {
                self.return_turn = 0.;
            }
        } else if (p.x < NORTH + 420. && forward.x < 0.)
            || (p.x > SOUTH - 420. && forward.x > 0.)
            || (p.y < EAST + 420. && forward.y < 0.)
            || (p.y > WEST - 420. && forward.y > 0.)
        {
            self.return_turn = forward.perp_dot(home).signum();
        }
    }

    fn fly(&mut self, steer: f32, elevator: f32, brake: bool, dt: f32) {
        self.guard_airspace();
        let returning = self.return_turn != 0.;
        if returning {
            self.throttle = self.throttle.max(0.8);
        }
        let approach = brake && !returning;
        if elevator != 0. || approach || self.throttle < 0.55 || self.altitude >= CRUISE - 1. {
            self.departure = false;
        }

        // a coordinated turn trades vertical lift for lateral acceleration.
        // as load increases, a banked wing stalls sooner.
        let stall_speed = STALL / math::cos(self.bank).sqrt();
        let stalled = self.speed < stall_speed + if self.phase == Phase::Stalled { 2. } else { 0. };
        self.phase = if stalled {
            Phase::Stalled
        } else {
            Phase::Airborne
        };
        let bank = if stalled {
            0.
        } else if returning {
            self.return_turn
        } else {
            steer * 0.95
        };
        self.bank += (bank - self.bank) * (3.5 * dt);
        self.heading += 9.81 * math::tan(self.bank) / self.speed.max(STALL) * dt;

        let pitch = if stalled {
            -0.34
        } else if returning || self.departure {
            ((CRUISE - self.altitude) * 0.0045).clamp(0., 0.245)
        } else if elevator != 0. {
            elevator * 0.34
        } else if approach {
            -0.095
        } else {
            0.
        };
        let ceiling = ((CEILING - self.altitude) * 0.008).max(0.);
        self.pitch += (pitch.min(ceiling) - self.pitch) * (2.8 * dt);

        // the air brake targets a stable final approach. the throttle otherwise
        // stays where the pilot left it, with drag growing as airspeed squared.
        if approach {
            self.throttle = 0.29;
        }
        let drag = 0.48 + 0.0023 * self.speed * self.speed + 0.58 * self.bank.abs();
        let brake_drag = if approach {
            ((self.speed - 26.) * 1.8).clamp(0., 7.)
        } else {
            0.
        };
        let accel = 6.6 * self.throttle - drag - 6.2 * math::sin(self.pitch) - brake_drag;
        self.speed = (self.speed + accel * dt).clamp(11., 63.);
        self.vertical = self.speed * math::sin(self.pitch) - if stalled { 2.5 } else { 0. };
        self.position += self.forward() * (self.speed * math::cos(self.pitch) * dt);
        self.altitude = (self.altitude + self.vertical * dt).clamp(0., CEILING);
        if self.hits_building() {
            self.stop(Phase::Crashed);
        } else if self.altitude <= 0. {
            let aligned = self.forward().y.abs() <= 0.36;
            if self.over_strip()
                && aligned
                && self.bank.abs() < 0.32
                && self.vertical > -5.
                && self.speed < 38.
                && !stalled
            {
                self.phase = Phase::Landed;
                self.throttle = 0.;
                self.pitch = 0.;
                self.vertical = 0.;
                self.bank = 0.;
            } else {
                self.stop(Phase::Crashed);
            }
        }
    }

    fn hits_building(&self) -> bool {
        let nose = self.forward();
        let right = Vec2::new(-nose.y, nose.x);
        let across = right * math::cos(self.bank);
        let drop = math::sin(self.bank);
        for span in [-5., -2.5, 0., 2.5, 5.] {
            let p = self.position + span * across;
            let floor = roof(p.x, p.y);
            let height = if span == 0. {
                self.altitude
            } else {
                self.altitude + 1.8 - span * drop
            };
            if (floor > 0. && height <= floor) || height < 0. {
                return true;
            }
        }
        let tip = self.position + nose * 3.;
        roof(tip.x, tip.y) >= self.altitude + 1.
    }
}

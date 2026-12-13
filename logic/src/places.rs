use super::*;

// the visitor keeps their own car, parked cars and broken posts across the trip.
// a separate patch of coordinates gives each level independent collision geometry.
#[derive(Default, Data)]
pub(crate) struct Visit {
    pub room: String,
    request: String,
    entry: Vec2,
    heading: f32,
    car: Vec2,
    car_heading: f32,
    walking: bool,
}

const GARAGE: Vec2 = Vec2::new(-8000., 0.);
const LOBBY: Vec2 = Vec2::new(-8200., 0.);
const ROOF: Vec2 = Vec2::new(-8400., 0.);
const ISLAND: Vec2 = Vec2::new(-8600., 0.);

impl Driver {
    pub(crate) fn enter(&mut self, request: &str) -> bool {
        if self.visit.request == request {
            return false;
        }
        self.visit.request = request.to_owned();
        let room = request.split(',').next().unwrap_or("");
        let origin = self.visit.room.as_str();
        if !self.walking && self.signed_speed().abs() > 1.5 {
            return false;
        }
        let here = self.position;
        let target = match (origin, room) {
            ("", "garage") if here.distance(START) < 31. => GARAGE + Vec2::Y * 15.,
            ("", "lobby") if self.walking && here.distance(START) < 31. => LOBBY + Vec2::Y * 5.,
            ("", "island") if self.walking && here.distance(Vec2::new(80., -925.)) < 65. => {
                ISLAND + Vec2::Y * 24.
            }
            ("garage", "lobby") if self.walking => LOBBY + Vec2::Y * 5.,
            ("lobby", "roof") => ROOF + Vec2::Y * 7.,
            ("roof", "lobby") => LOBBY + Vec2::Y * 5.,
            ("lobby", "garage") => GARAGE + Vec2::new(0., -16.),
            (_, "street") if !origin.is_empty() => self.visit.entry,
            _ => return false,
        };
        if origin.is_empty() {
            self.visit.entry = self.position;
            self.visit.heading = self.heading;
            self.visit.car = self.car;
            self.visit.car_heading = self.car_heading;
            self.visit.walking = self.walking;
        }
        self.position = target;
        if room == "street" {
            self.visit.room.clear();
            self.car = self.visit.car;
            self.car_heading = self.visit.car_heading;
            self.heading = self.visit.heading;
            self.walking = self.visit.walking;
        } else {
            self.visit.room = room.to_owned();
            self.heading = 0.;
            if !self.walking {
                self.car = target;
                self.car_heading = 0.;
            }
        }
        self.stop();
        true
    }

    pub(super) fn room_contact(&self, p: Vec2, radius: f32) -> Option<Contact> {
        let (origin, w, d) = match self.visit.room.as_str() {
            "garage" => (GARAGE, 16., 21.),
            "lobby" => (LOBBY, 8., 7.),
            "roof" => (ROOF, 10., 10.),
            _ => (ISLAND, 65., 38.),
        };
        let point = p - origin;
        let mut hit = None;
        for (normal, distance) in [
            (Vec2::X, point.x + w),
            (-Vec2::X, w - point.x),
            (Vec2::Y, point.y + d),
            (-Vec2::Y, d - point.y),
        ] {
            deepest(
                &mut hit,
                Contact {
                    normal,
                    depth: radius - distance,
                    prop: None,
                    parked: None,
                },
            );
        }
        if self.walking {
            let axle = forward(self.car_heading) * AXLE;
            for offset in [-axle, Vec2::ZERO, axle] {
                circle(&mut hit, p - self.car - offset, radius + CAR_RADIUS);
            }
        }
        hit
    }
}

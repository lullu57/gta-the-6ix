use super::district::{BOUNDS, BUILDINGS, OBSTACLES, ROADS};
use exact_game::*;

// bremner, 275 m along the original route in the right-hand lane.
const START: Vec2 = Vec2::new(21.745, -268.604);
const HEADING: f32 = -0.47884;
const CAR_RADIUS: f32 = 0.98;
const AXLE: f32 = 1.26;
const WALK_RADIUS: f32 = 0.35;

#[derive(Resource)]
pub(super) struct Driver {
    pub position: Vec2,
    pub heading: f32,
    pub car: Vec2,
    pub car_heading: f32,
    pub walking: bool,
    pub steering: f32,
    pub slip: f32,
    pub impact: f32,
    velocity: Vec2,
}

impl Default for Driver {
    fn default() -> Self {
        Self {
            position: START,
            heading: HEADING,
            car: START,
            car_heading: HEADING,
            walking: false,
            steering: 0.,
            slip: 0.,
            impact: 0.,
            velocity: Vec2::ZERO,
        }
    }
}

fn forward(heading: f32) -> Vec2 {
    Vec2::new(math::sin(heading), -math::cos(heading))
}

fn right(direction: Vec2) -> Vec2 {
    Vec2::new(-direction.y, direction.x)
}

fn approach(value: f32, target: f32, step: f32) -> f32 {
    value + (target - value).clamp(-step, step)
}

impl Driver {
    pub fn forward(&self) -> Vec2 {
        forward(self.heading)
    }

    pub fn signed_speed(&self) -> f32 {
        let speed = self.velocity.length();
        if self.velocity.dot(self.forward()) < 0. {
            -speed
        } else {
            speed
        }
    }

    pub fn step(&mut self, axis: Vec2, brake: bool, interact: bool, dt: f32) -> bool {
        if interact && self.change_mode() {
            return true;
        }
        if axis == Vec2::ZERO
            && self.velocity == Vec2::ZERO
            && self.steering == 0.
            && self.impact == 0.
        {
            return false;
        }

        let previous = (self.position, self.heading);
        self.impact = (self.impact - 3. * dt).max(0.);
        if self.walking {
            self.heading += axis.x * 2.4 * dt;
            let target = if axis.y > 0. { 3.2 } else { 2. } * axis.y;
            let facing = self.forward();
            self.velocity = facing * approach(self.velocity.dot(facing), target, 14. * dt);
        } else {
            self.drive(axis, brake, dt);
        }
        self.position += self.velocity * dt;
        self.resolve_contacts(previous);
        if self.velocity.length_squared() < 0.0001 {
            self.velocity = Vec2::ZERO;
        }
        if !self.walking {
            self.car = self.position;
            self.car_heading = self.heading;
            self.slip = (self.velocity.dot(right(self.forward())).abs() / 5.).min(1.);
        }
        true
    }

    fn drive(&mut self, axis: Vec2, brake: bool, dt: f32) {
        let paved = on_road(self.position);
        let facing = self.forward();
        let along = self.velocity.dot(facing);
        let steer_rate = if axis.x == 0. { 5.6 } else { 3.8 };
        self.steering = approach(self.steering, axis.x, steer_rate * dt);

        // opposite throttle brakes first. keep holding to engage reverse.
        let speed = if brake || along * axis.y < 0. {
            let deceleration = if brake { 8.5 } else { 12. };
            approach(along, 0., deceleration * dt)
        } else {
            let (power, rolling, drag) = if paved {
                (7.8, 1.15, 0.0065)
            } else {
                (6.1, 2.4, 0.042)
            };
            let engine = axis.y * if axis.y >= 0. { power } else { 4.8 };
            // preserve low-speed control with a partial touch-stick deflection.
            let resistance = if engine == 0. {
                rolling
            } else {
                (engine.abs() * 0.5).min(rolling)
            };
            let loss = resistance + drag * along * along;
            approach(along + engine * dt, 0., loss * dt).clamp(-8., 32.)
        };

        // tight low-speed steering opens up as speed rises. rotate the car
        // before applying tyre grip so a handbrake turn carries momentum.
        let curvature = 0.225 / (1. + 0.013 * speed * speed);
        let yaw = self.steering * speed * curvature * if brake { 1.85 } else { 1. };
        self.heading += yaw * dt;
        let side = right(self.forward());
        self.velocity += facing * (speed - along);
        let grip = if brake && speed.abs() > 1. {
            1.7
        } else if paved {
            12.
        } else {
            6.5
        };
        self.velocity -= side * self.velocity.dot(side) * (grip * dt).min(1.);
    }

    fn change_mode(&mut self) -> bool {
        if self.walking {
            if self.position.distance_squared(self.car) > 3.5 * 3.5 {
                return false;
            }
            self.position = self.car;
            self.heading = self.car_heading;
        } else {
            if self.velocity.length_squared() > 1.5 * 1.5 {
                return false;
            }
            let facing = self.forward();
            let door = right(facing) * 1.85;
            let end = facing * 3.;
            let Some(offset) = [-door, door, -end, end]
                .into_iter()
                .find(|&offset| contact(self.car + offset, WALK_RADIUS).is_none())
            else {
                return false;
            };
            self.position += offset;
        }
        self.walking = !self.walking;
        self.velocity = Vec2::ZERO;
        self.steering = 0.;
        self.slip = 0.;
        self.impact = 0.;
        true
    }

    fn resolve_contacts(&mut self, previous: (Vec2, f32)) {
        let spine = self.forward() * AXLE;
        let parked = forward(self.car_heading) * AXLE;
        for _ in 0..4 {
            let mut hit = None;
            if self.walking {
                hit = contact(self.position, WALK_RADIUS);
                for offset in [-parked, Vec2::ZERO, parked] {
                    circle(
                        &mut hit,
                        self.position - (self.car + offset),
                        WALK_RADIUS + CAR_RADIUS,
                    );
                }
            } else {
                for offset in [-spine, Vec2::ZERO, spine] {
                    if let Some(c) = contact(self.position + offset, CAR_RADIUS) {
                        deepest(&mut hit, c);
                    }
                }
            }
            let Some(c) = hit else { return };
            self.position += c.normal * (c.depth + 0.001);
            let closing = (-self.velocity.dot(c.normal)).max(0.);
            // take out only the component aimed into the wall. retain tangential
            // motion on scrapes so the player can steer or back out.
            self.velocity += c.normal * closing;
            if !self.walking {
                self.impact = self.impact.max(((closing - 0.8) / 11.).clamp(0., 1.));
            }
        }
        // a turn wedged between opposing faces cannot be resolved by translation.
        (self.position, self.heading) = previous;
        self.velocity = Vec2::ZERO;
    }
}

fn segment_delta(point: Vec2, a: Vec2, b: Vec2) -> Vec2 {
    let edge = b - a;
    let t = (point - a).dot(edge) / edge.length_squared().max(0.000001);
    point - (a + edge * t.clamp(0., 1.))
}

fn on_road(point: Vec2) -> bool {
    ROADS.iter().any(|&[x, z, u, v, width]| {
        segment_delta(point, Vec2::new(x, z), Vec2::new(u, v)).length_squared() <= width * width
    })
}

// precompute one broad-phase box per footprint without storing geometry in
// snapshots or constructing a second copy of the map every time the game resets.
static BOXES: [[f32; 4]; BUILDINGS.len()] = {
    let mut boxes = [[0.; 4]; BUILDINGS.len()];
    let mut i = 0;
    while i < BUILDINGS.len() {
        let vertices = BUILDINGS[i];
        let [x, z] = vertices[0];
        let mut bounds = [x, z, x, z];
        let mut j = 1;
        while j < vertices.len() {
            let [x, z] = vertices[j];
            bounds = [
                bounds[0].min(x),
                bounds[1].min(z),
                bounds[2].max(x),
                bounds[3].max(z),
            ];
            j += 1;
        }
        boxes[i] = bounds;
        i += 1;
    }
    boxes
};

struct Contact {
    normal: Vec2,
    depth: f32,
}

fn deepest(hit: &mut Option<Contact>, c: Contact) {
    if c.depth > 0. && hit.as_ref().is_none_or(|old| c.depth > old.depth) {
        *hit = Some(c);
    }
}

fn circle(hit: &mut Option<Contact>, delta: Vec2, radius: f32) {
    if delta.length_squared() < radius * radius {
        let d = delta.length();
        let normal = if d > 0. { delta / d } else { Vec2::X };
        deepest(
            hit,
            Contact {
                normal,
                depth: radius - d,
            },
        );
    }
}

fn footprint(hit: &mut Option<Contact>, p: Vec2, radius: f32, polygon: &[[f32; 2]]) {
    let mut a = Vec2::from_array(polygon[polygon.len() - 1]);
    let mut closest = p - a;
    let mut inside = false;
    for &vertex in polygon {
        let b = Vec2::from_array(vertex);
        let delta = segment_delta(p, a, b);
        if delta.length_squared() < closest.length_squared() {
            closest = delta;
        }
        if (a.y > p.y) != (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y) {
            inside = !inside;
        }
        a = b;
    }
    if inside {
        deepest(
            hit,
            Contact {
                normal: -closest.normalize_or_zero(),
                depth: radius + closest.length(),
            },
        );
    } else {
        circle(hit, closest, radius);
    }
}

fn contact(p: Vec2, radius: f32) -> Option<Contact> {
    let mut hit = None;
    let [min_x, min_z, max_x, max_z] = BOUNDS;
    for (normal, distance) in [
        (Vec2::X, p.x - min_x),
        (-Vec2::X, max_x - p.x),
        (Vec2::Y, p.y - min_z),
        (-Vec2::Y, max_z - p.y),
    ] {
        deepest(
            &mut hit,
            Contact {
                normal,
                depth: radius - distance,
            },
        );
    }
    for &[x, z, r] in OBSTACLES {
        circle(&mut hit, p - Vec2::new(x, z), r + radius);
    }
    for (&polygon, &[x, z, u, v]) in BUILDINGS.iter().zip(&BOXES) {
        if p.x + radius < x || p.x - radius > u || p.y + radius < z || p.y - radius > v {
            continue;
        }
        footprint(&mut hit, p, radius, polygon);
    }
    hit
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn footprint_respects_concavities_and_repeated_vertices() {
        let shape = [
            [0., 0.],
            [5., 0.],
            [5., 2.],
            [2., 2.],
            [2., 5.],
            [0., 5.],
            [0., 0.],
        ];
        let mut hit = None;
        footprint(&mut hit, Vec2::new(3., 3.), 0.5, &shape);
        assert!(hit.is_none());
        footprint(&mut hit, Vec2::new(2.25, 3.), 0.5, &shape);
        let outside = hit.unwrap();
        assert_eq!(outside.normal, Vec2::X);
        assert_eq!(outside.depth, 0.25);

        let mut inside = None;
        footprint(&mut inside, Vec2::new(1.75, 3.), 0.5, &shape);
        let inside = inside.unwrap();
        assert_eq!(inside.normal, Vec2::X);
        assert_eq!(inside.depth, 0.75);
    }

    #[test]
    fn district_limits_block_both_a_walker_and_a_car() {
        let [x, z, u, v] = BOUNDS;
        for radius in [WALK_RADIUS, CAR_RADIUS] {
            for p in [
                Vec2::new(x, 0.),
                Vec2::new(0., z),
                Vec2::new(u, 0.),
                Vec2::new(0., v),
            ] {
                assert!(contact(p, radius).is_some());
            }
        }
    }

    #[test]
    fn blocked_drivers_door_uses_the_other_side() {
        let at_edge = Vec2::new(BOUNDS[0] + CAR_RADIUS + 0.1, -670.);
        let mut driver = Driver {
            position: at_edge,
            car: at_edge,
            heading: 0.,
            car_heading: 0.,
            ..Driver::default()
        };
        assert!(driver.change_mode());
        assert!(driver.position.x > at_edge.x + CAR_RADIUS);
        assert!(contact(driver.position, WALK_RADIUS).is_none());
        assert!(driver.change_mode());
        assert_eq!(driver.position, at_edge);
    }

    #[test]
    fn pedestrian_cannot_walk_through_the_parked_car() {
        let mut driver = Driver::default();
        assert!(driver.change_mode());
        let offset = driver.car - driver.position;
        driver.heading = math::atan2(offset.x, -offset.y);
        for _ in 0..90 {
            driver.step(Vec2::Y, false, false, 1. / 60.);
        }
        let gap = driver.position.distance(driver.car);
        assert!(gap >= CAR_RADIUS + WALK_RADIUS && gap < 1.35);
        assert!(driver.change_mode());
        assert_eq!(driver.position, START);
    }
}

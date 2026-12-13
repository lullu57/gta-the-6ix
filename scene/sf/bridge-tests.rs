use super::*;

const DT: f32 = 1. / 60.;

// mirror the atlas pins and the nearest-section selection in bay-bridges.js.
// start at rest with no deck id, just as a drive-here arrival does.
fn start(lane: u8) -> (Driver, Vec<Vec2>) {
    let pin = match lane {
        1 => Vec2::new(-1636., 7008.),
        2 => Vec2::new(-3436., 7240.),
        3 => Vec2::new(563., -815.),
        4 => Vec2::new(-3050., -5650.),
        _ => unreachable!(),
    };
    let mut spans = Vec::new();
    for row in SEGMENTS.chunks_exact(48) {
        let get = |j: usize| f32::from_le_bytes(row[j * 4..j * 4 + 4].try_into().unwrap());
        if get(7) as u8 == lane {
            let run = Vec2::new(get(3) - get(0), get(4) - get(1)).length();
            assert!(
                (get(5) - get(2)).abs() < run * 0.1,
                "steep section at {:?}",
                (get(0), get(1))
            );
            spans.push((Vec2::new(get(0), get(1)), Vec2::new(get(3), get(4))));
        }
    }
    let progress = |p: Vec2| match lane {
        1 => -p.x,
        2 => p.x,
        3 => -p.y,
        _ => p.y,
    };
    spans.sort_by(|a, b| progress(a.0).total_cmp(&progress(b.0)));
    for pair in spans.windows(2) {
        assert_eq!(pair[0].1, pair[1].0, "gap on deck {lane}");
    }
    let index = (0..spans.len())
        .min_by(|&a, &b| {
            spans[a]
                .0
                .distance_squared(pin)
                .total_cmp(&spans[b].0.distance_squared(pin))
        })
        .unwrap();
    let (a, b) = spans[index];
    let position = (a + b) * 0.5;
    let heading = math::atan2(b.x - a.x, a.y - b.y);
    let driver = Driver {
        position,
        car: position,
        heading,
        car_heading: heading,
        ..Driver::default()
    };
    (driver, spans[index..].iter().map(|s| s.1).collect())
}

fn cross(lane: u8, minimum_distance: f32) {
    let (mut driver, path) = start(lane);
    let end = *path.last().unwrap();
    let mut target = 1;
    let mut distance = 0.;
    let mut peak: f32 = 0.;
    let mut changed_lane = false;
    let mut lateral = 0.;
    let mut height = surface(driver.position, driver.forward(), 0)
        .unwrap()
        .height;
    for _ in 0..60 * 240 {
        // steer toward a point ahead using only the normal controller inputs.
        let p = driver.position;
        while target + 1 < path.len() && path[target].distance(p) < 26. {
            target += 1;
        }
        // move one traffic lane right and back on the stacked span.
        let passing = lane >= 3 && (-1800. ..-1200.).contains(&p.y);
        lateral = approach(lateral, if passing { 3.8 } else { 0. }, 1.8 * DT);
        let tangent = (path[target] - path[target - 1]).normalize_or_zero();
        let offset = path[target] + right(tangent) * lateral - p;
        let steer = (right(driver.forward()).dot(offset.normalize_or_zero()) * 7.).clamp(-1., 1.);
        let speed = driver.signed_speed();
        let throttle = (38. - speed).clamp(0., 1.);
        let axis = Vec2::new(steer, throttle).clamp_length_max(1.);
        driver.step(axis, false, false, DT);
        assert_eq!(
            driver.highway, lane,
            "lost deck at {p:?} after {distance} m"
        );
        let s = surface(driver.position, driver.forward(), lane).unwrap();
        if passing && s.side > 3.4 {
            changed_lane = true;
        }
        let next = driver.signed_speed();
        assert!(
            (next - speed).abs() < 0.4,
            "speed jump at {p:?}: {speed} -> {next}"
        );
        assert!(
            (s.height - height).abs() < 0.08,
            "height jump at {p:?}: {height} -> {}",
            s.height
        );
        assert!(
            s.side.abs() + CAR_RADIUS <= s.limit,
            "through rail at {p:?}"
        );
        height = s.height;
        distance += driver.position.distance(p);
        peak = peak.max(next);
        if driver.position.distance(end) < 2. {
            assert!(distance >= minimum_distance, "short crossing: {distance} m");
            assert!(peak > 35., "peak speed {peak} m/s");
            if lane >= 3 {
                assert!(
                    changed_lane && s.side.abs() < 1.,
                    "failed lane change on deck {lane}"
                );
            }
            // cross the last seam under power, then verify the handoff to land.
            for _ in 0..8 {
                driver.step(Vec2::Y, false, false, DT);
                if driver.highway == 0 {
                    let p = driver.position;
                    let ground = super::super::super::location::terrain(p.x, p.y);
                    assert!((ground - height).abs() < 0.35, "exit step on deck {lane}");
                    assert!(driver.signed_speed() > 30., "blocked exit on deck {lane}");
                    eprintln!("deck {lane}: {distance:.0} m, peak {:.1} km/h", peak * 3.6);
                    return;
                }
                assert_eq!(driver.highway, lane);
            }
            panic!("failed to leave deck {lane}");
        }
    }
    panic!(
        "deck {lane} stalled after {distance} m at {:?}",
        driver.position
    );
}

#[test]
fn golden_gate_northbound() {
    cross(1, 2600.);
}
#[test]
fn golden_gate_southbound() {
    cross(2, 1850.);
}
#[test]
fn bay_bridge_eastbound() {
    cross(3, 6700.);
}
#[test]
fn bay_bridge_westbound() {
    cross(4, 6650.);
}

#[test]
fn west_span_carries_eastbound_traffic_below_westbound() {
    let p = Vec2::new(-187., -1450.);
    let east = Vec2::new(-2395., -2035.).normalize_or_zero();
    let lower = surface(p, east, 0).unwrap();
    let upper = surface(p, -east, 0).unwrap();
    assert_eq!((lower.lane, upper.lane), (3, 4));
    assert!((upper.height - lower.height - 10.).abs() < 0.2);
}

#[test]
fn rail_strikes_keep_the_car_on_its_own_deck() {
    for lane in 1..=4 {
        for side in [-1., 1.] {
            let (mut car, _) = start(lane);
            car.step(Vec2::Y, false, false, DT);
            assert_eq!(car.highway, lane);
            let s = surface(car.position, car.forward(), lane).unwrap();
            let normal = right(s.tangent) * side;
            car.position += normal * (s.limit - CAR_RADIUS - 0.7);
            car.heading += side * 0.32;
            car.velocity = car.forward() * 27.;
            for _ in 0..12 {
                car.step(Vec2::Y, false, false, DT);
                assert_eq!(car.highway, lane);
                let s = surface(car.position, car.forward(), lane).unwrap();
                assert!(s.side.abs() + CAR_RADIUS <= s.limit);
                if car.impact > 0. {
                    break;
                }
            }
            assert!(car.impact > 0., "missed rail {side} on {lane}");
            assert!(car.velocity.dot(normal) <= 0.);
            assert!(car.velocity.dot(s.tangent) > 20.);
        }
    }
}

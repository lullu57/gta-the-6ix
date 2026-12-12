use exact_game::{Sim, Transform, Value};
use toronto_drive_logic::{Options, TorontoDrive};

type Game = Sim<TorontoDrive>;

fn game() -> Game {
    Sim::new(Options::default()).unwrap()
}

// exercise the exact values consumed by the deck rather than private state.
fn pose(game: &Game) -> [f32; 15] {
    let value = game.world().published("pose").unwrap();
    let fields: Vec<f32> = value
        .as_str()
        .unwrap()
        .split(',')
        .map(|v| v.parse().unwrap())
        .collect();
    fields.try_into().unwrap()
}

fn interact(game: &mut Game) {
    game.tap("KeyE");
    game.run(34.);
}

#[test]
fn bremner_start_and_free_steering_in_both_directions() {
    for (key, sign) in [("KeyA", -1.), ("ArrowRight", 1.)] {
        let mut game = game();
        let start = pose(&game);
        assert_eq!(&start[..3], &[21.745, -268.604, -0.47884]);
        assert_eq!(&start[..3], &start[3..6]);
        assert_eq!(&start[6..11], &[0.; 5]);
        assert_eq!(&start[11..], &[900., 1., 0., 0.]);

        game.key_down("ArrowUp");
        game.run(1000.);
        let straight = pose(&game);
        assert!(straight[1] < start[1] - 2.);
        assert_eq!(straight[2], start[2]);
        game.hold(key, 700.);
        let turn = pose(&game);
        assert!((turn[2] - start[2]) * sign > 0.2, "{turn:?}");
        assert!(turn[8] * sign > 0.5);
        assert_eq!(&turn[..3], &turn[3..6]);
        game.key_up("ArrowUp");
        game.run(300.);
        let coasting = pose(&game);
        assert_eq!(coasting[8], 0.);
        assert!(coasting[7] > 0. && coasting[7] < turn[7]);
        assert!((coasting[2] - start[2]) * sign > 0.2);
    }
}

#[test]
fn combined_steering_and_throttle_give_a_small_recoverable_slide() {
    // exact normalizes simultaneous directional keys to a circular stick.
    // use the actual key path to verify the feel of a powered corner.
    fn corner(run_up: f64, handbrake: bool) -> ([f32; 15], [f32; 15]) {
        let mut game = game();
        game.key_down("KeyW");
        game.run(run_up);
        if handbrake {
            game.key_down("Space");
        }
        game.hold("KeyA", 500.);
        let turn = pose(&game);
        game.key_up("KeyW");
        if handbrake {
            game.key_up("Space");
        }
        game.run(550.);
        (turn, pose(&game))
    }
    let (slow, _) = corner(550., false);
    let (powered, straight) = corner(1800., false);
    let (locked, _) = corner(1800., true);
    assert!(slow[9] < 0.1);
    assert!((0.2..0.5).contains(&powered[9]), "{powered:?}");
    assert_eq!(powered[10], 0.);
    assert!(straight[9] < 0.09);
    assert!(locked[9] > powered[9] + 0.2);
}

#[test]
fn brake_before_reverse_and_report_unsigned_kmh() {
    let mut game = game();
    game.hold("KeyW", 1000.);
    let moving = pose(&game);
    interact(&mut game);
    assert_eq!(pose(&game)[6], 0., "do not eject a moving driver");
    game.key_down("KeyS");
    game.run(250.);
    let braking = pose(&game);
    assert!(braking[7] > 0. && braking[7] < moving[7]);
    assert_eq!(&braking[12..], &[1., 0., 1.]);
    game.run(1400.);
    let reversing = pose(&game);
    assert!(reversing[7] < -2.);
    assert_eq!(&reversing[12..], &[-1., 1., 0.]);
    assert!(reversing[1] > braking[1]);
    let kmh = game
        .world()
        .published("speed")
        .unwrap()
        .as_number()
        .unwrap();
    assert_eq!(kmh, (-reversing[7] * 3.6).round() as f64);
    game.key_up("KeyS");
    game.hold("Space", 1500.);
    assert_eq!(pose(&game)[7], 0.);
}

#[test]
fn handbrake_turn_slides_and_recovers_without_auto_reverse() {
    let mut game = game();
    game.hold("KeyW", 1500.);
    game.key_down("KeyD");
    game.key_down("Space");
    game.run(450.);
    let drift = pose(&game);
    assert!(drift[9] > 0.3 && drift[9] <= 1., "{drift:?}");
    assert!(drift[7] > 0.);
    game.key_up("KeyD");
    game.run(1500.);
    let stopped = pose(&game);
    assert_eq!(stopped[7], 0.);
    assert_eq!(stopped[9], 0.);
    game.run(500.);
    assert_eq!(stopped, pose(&game));
}

#[test]
fn walk_turn_and_reenter_only_near_the_parked_car() {
    let mut game = game();
    let car = pose(&game);
    interact(&mut game);
    let outside = pose(&game);
    assert_eq!(outside[6], 1.);
    assert_eq!(&outside[11..], &[0., 1., 0., 0.]);
    assert_ne!(&outside[..2], &car[..2]);
    assert_eq!(&outside[3..6], &car[..3]);
    assert_eq!(game.get::<Transform>("camera").unwrap().position.y, 1.68);

    game.hold("KeyW", 1600.);
    interact(&mut game);
    let away = pose(&game);
    assert_eq!(away[6], 1.);
    assert_eq!(&away[3..6], &car[..3]);
    assert!(away[1] < outside[1] - 3.);
    game.hold("KeyS", 1950.);
    game.hold("ArrowLeft", 350.);
    assert!(pose(&game)[2] < outside[2] - 0.5);
    interact(&mut game);
    assert_eq!(pose(&game), car);
    assert_eq!(game.get::<Transform>("camera").unwrap().position.y, 1.55);
}

#[test]
fn steering_and_momentum_survive_a_save_round_trip() {
    let mut first = game();
    first.key_down("KeyW");
    first.run(850.);
    first.key_down("KeyD");
    first.run(150.);
    let save = first.save().unwrap();
    let mut restored = game();
    restored.restore(&save).unwrap();
    for sim in [&mut first, &mut restored] {
        sim.run(400.);
        sim.key_up("KeyD");
        sim.key_up("KeyW");
        sim.hold("Space", 850.);
    }
    assert_eq!(pose(&first), pose(&restored));
    assert_eq!(first.world().hash(), restored.world().hash());
}

#[test]
fn turn_from_bremner_onto_rees_street() {
    let mut game = game();
    game.hold("KeyW", 1400.);
    game.hold("KeyA", 300.);
    game.hold("KeyW", 700.);
    game.run(2600.);
    game.hold("KeyD", 1700.);
    game.hold("KeyW", 1900.);

    // across the intersection, within a lane of the rees street centreline.
    let end = pose(&game);
    assert!(
        (end[0] - 9.).abs() < 3. && (end[1] + 333.).abs() < 3.,
        "{end:?}"
    );
    assert!((end[2] - 0.98).abs() < 0.15 && end[7] > 12.);
}

#[test]
fn straight_ahead_grazes_parked_cars_then_stops_at_a_building() {
    let mut game = game();
    game.key_down("KeyW");
    let mut scrape = false;
    let mut hit_wall = false;
    for _ in 0..125 {
        game.run(100.);
        let p = pose(&game);
        if p[1] > -305. && p[10] > 0.2 {
            scrape = true;
            assert!(p[7] > 8., "side contact should preserve momentum");
        }
        if p[1] < -365. && p[10] > 0.35 {
            hit_wall = true;
        }
        assert!(p[1] > -372., "passed through the wall {p:?}");
    }
    let stopped = pose(&game);
    assert!(scrape && hit_wall && stopped[7] < 1., "{stopped:?}");
    game.key_up("KeyW");
    game.hold("KeyS", 1500.);
    let reverse = pose(&game);
    assert!(
        reverse[7] < -2. && reverse[1] > stopped[1] + 1.,
        "{stopped:?} -> {reverse:?}"
    );
    assert_eq!(reverse[10], 0.);
}

#[test]
fn elapsed_ticks_include_idle_time_without_republishing_every_frame() {
    let mut game = game();
    let ticks = |g: &Game| g.world().published("ticks").unwrap().as_number().unwrap();
    game.run(2000.);
    assert_eq!(ticks(&game), 0.);
    game.hold("KeyW", 500.);
    assert_eq!(ticks(&game), 150.);
    assert_eq!(ticks(&game), game.world().tick() as f64);
    game.key_down("Space");
    game.run(1000.);
    let parked = ticks(&game);
    game.run(1000.);
    assert_eq!(ticks(&game), parked);
    game.key_up("Space");
    game.run(17.);
    assert_eq!(ticks(&game), game.world().tick() as f64);
}

fn broken(g: &Game) -> String {
    g.world()
        .published("broken")
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned()
}

#[test]
fn clipping_a_parking_sign_records_one_hit_through_save_and_restart() {
    let mut first = game();
    assert!(broken(&first).is_empty());
    first.key_down("KeyW");
    first.run(600.);
    first.hold("KeyD", 775.);
    first.run(750.);
    let hit = broken(&first);
    let fields: Vec<&str> = hit.split(',').collect();
    assert_eq!(fields.len(), 3, "{hit}");
    assert!(fields[0].parse::<usize>().is_ok());
    assert!(fields[1].parse::<f32>().unwrap().abs() < 2.);
    assert!(fields[2].parse::<f32>().unwrap() < -8.);
    assert!(pose(&first)[7] > 8., "impact should leave forward momentum");

    let mut restored = game();
    restored.restore(&first.save().unwrap()).unwrap();
    for sim in [&mut first, &mut restored] {
        assert_eq!(broken(sim), hit);
        sim.run(220.);
        assert_eq!(broken(sim), hit);
    }
    assert_eq!(first.world().hash(), restored.world().hash());
    restored.bind(&[Value::Bool(true)], None).unwrap();
    assert_eq!(broken(&restored), "");
    assert_eq!(pose(&restored), pose(&game()));
    assert_eq!(
        restored.world().published("ticks").unwrap().as_number(),
        Some(0.)
    );
}

#[test]
fn sustained_left_turn_takes_down_the_lamp_at_bremner() {
    let mut g = game();
    g.key_down("KeyW");
    g.run(1600.);
    g.key_down("KeyA");
    let mut hit = None;
    for _ in 0..30 {
        g.run(100.);
        if !broken(&g).is_empty() {
            let p = pose(&g);
            assert!(
                (p[0] + 16.1).abs() < 4. && (p[1] + 288.57).abs() < 4.,
                "{p:?}"
            );
            assert!(p[10] > 0.05);
            hit = Some(broken(&g));
            break;
        }
    }
    let record = hit.expect("missed the lamp");
    let fields: Vec<_> = record.split(',').collect();
    assert!(fields[1].parse::<f32>().unwrap() < -14.);
    assert!(fields[2].parse::<f32>().unwrap() > 3.);
    g.run(400.);
    assert_eq!(broken(&g), record);
}

fn parked(g: &Game) -> String {
    g.world()
        .published("parked")
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned()
}

#[test]
fn moving_parked_car_survives_save_and_restart_resets_the_curb() {
    let mut first = game();
    assert!(parked(&first).is_empty());
    first.key_down("KeyW");
    first.run(3200.);
    let moving = parked(&first);
    assert!(!moving.is_empty());
    let mut restored = game();
    restored.restore(&first.save().unwrap()).unwrap();
    assert_eq!(parked(&restored), moving);
    for sim in [&mut first, &mut restored] {
        sim.run(750.);
    }
    assert_ne!(parked(&first), moving);
    assert_eq!(parked(&restored), parked(&first));
    assert_eq!(restored.world().hash(), first.world().hash());
    restored.bind(&[Value::Bool(true)], None).unwrap();
    assert!(parked(&restored).is_empty());
}

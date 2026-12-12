use exact_game::{Sim, Transform};
use toronto_drive_logic::{Options, TorontoDrive};

type Game = Sim<TorontoDrive>;

fn game() -> Game {
    Sim::new(Options::default()).unwrap()
}

// exercise the exact values consumed by the deck rather than private state.
fn pose(game: &Game) -> [f32; 11] {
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
        assert_eq!(&start[6..], &[0.; 5]);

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
    game.run(1400.);
    let reversing = pose(&game);
    assert!(reversing[7] < -2.);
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
    game.hold("KeyW", 1800.);
    game.hold("KeyA", 300.);
    game.hold("KeyW", 700.);
    game.run(2250.);
    game.hold("KeyD", 1800.);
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

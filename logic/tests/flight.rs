use exact_game::Sim;
use toronto_drive_logic::{Options, TorontoDrive};

type Game = Sim<TorontoDrive>;

fn game() -> Game {
    Sim::new(Options::default()).unwrap()
}

fn published(game: &Game, name: &str) -> String {
    game.world()
        .published(name)
        .unwrap()
        .as_str()
        .unwrap()
        .into()
}

fn flight(game: &Game) -> [f32; 11] {
    let fields: Vec<f32> = published(game, "flight")
        .split(',')
        .map(|v| v.parse().unwrap())
        .collect();
    assert!(fields.iter().all(|v| v.is_finite()));
    fields.try_into().unwrap()
}

fn tap(game: &mut Game, key: &str) {
    game.tap(key);
    game.run(34.);
}

#[test]
fn plane_freezes_ground_and_returns_to_the_same_walker() {
    let mut g = game();
    tap(&mut g, "KeyL");
    assert_eq!(published(&g, "flight"), "");
    g.hold("ArrowUp", 650.);
    g.hold("Space", 1100.);
    tap(&mut g, "KeyE");
    let pose = published(&g, "pose");
    assert_eq!(pose.split(',').nth(6), Some("1"));
    tap(&mut g, "KeyF");
    let start = flight(&g);
    assert_eq!(start[0], 1440.);
    assert_eq!(start[9], 0.);
    g.hold("KeyW", 1800.);
    assert_eq!(flight(&g)[9], 1.);
    assert_eq!(published(&g, "pose"), pose);
    tap(&mut g, "KeyX");
    assert_eq!(flight(&g), start);
    tap(&mut g, "KeyF");
    assert_eq!(published(&g, "flight"), "");
    assert_eq!(published(&g, "pose"), pose);
}

#[test]
fn depart_over_downtown_and_bank_back_at_the_boundary() {
    let mut g = game();
    tap(&mut g, "KeyF");
    g.hold("KeyW", 7000.);
    let airborne = flight(&g);
    assert_eq!(airborne[9], 2., "{airborne:?}");
    assert!(airborne[1] > 4. && airborne[8] > 4.);
    let mut turned = false;
    let mut northmost = airborne[0];
    for _ in 0..175 {
        g.run(1000.);
        let p = flight(&g);
        assert_eq!(p[9], 2., "{p:?}");
        assert!(
            p[0] > -4230. && p[0] < 2350. && p[2] > -3600. && p[2] < 2400.,
            "{p:?}"
        );
        if p[0] < -200. {
            assert!(p[1] > 300. && p[1] < 321., "{p:?}");
        }
        northmost = northmost.min(p[0]);
        turned |= p[10] == 1.;
    }
    let inbound = flight(&g);
    assert!(
        northmost < -3630. && turned && inbound[10] == 0. && inbound[0] > -1500.,
        "{inbound:?}"
    );
}

#[test]
fn approach_and_brake_land_on_runway_36() {
    let mut g = game();
    tap(&mut g, "KeyF");
    tap(&mut g, "KeyL");
    let initial = flight(&g);
    assert!((initial[1] - 82.).abs() < 1. && initial[9] == 2.);
    g.hold("Space", 39000.);
    let end = flight(&g);
    assert_eq!(end[9], 4., "{end:?}");
    assert!(end[1] == 0. && end[6] == 0. && end[7] == 0. && end[8] == 0.);
    assert!((1200.0..1300.0).contains(&end[0]), "{end:?}");
    g.hold("KeyW", 7000.);
    assert_eq!(flight(&g)[9], 2.);
}

#[test]
fn power_can_change_while_the_pilot_pitches_up_or_down() {
    let mut g = game();
    tap(&mut g, "KeyF");
    tap(&mut g, "KeyL");
    g.key_down("ArrowUp");
    g.hold("KeyW", 700.);
    g.key_up("ArrowUp");
    let climb = flight(&g);
    assert!(climb[4] > 0.2 && climb[7] > 0.75, "{climb:?}");
    g.key_down("ArrowDown");
    g.hold("KeyS", 700.);
    g.key_up("ArrowDown");
    let descent = flight(&g);
    assert!(descent[4] < -0.2 && descent[7] < 0.35, "{descent:?}");
}

#[test]
fn pitch_and_bank_can_be_combined_without_changing_engine_power() {
    let mut g = game();
    tap(&mut g, "KeyF");
    tap(&mut g, "KeyL");
    g.key_down("ArrowUp");
    g.hold("ArrowRight", 1400.);
    g.key_up("ArrowUp");
    let rising = flight(&g);
    assert!(
        rising[4] > 0.2 && rising[5] > 0.47 && rising[3] > -1.5 && rising[7] == 0.29,
        "{rising:?}"
    );
    g.run(1500.);
    let level = flight(&g);
    assert!(level[4].abs() < 0.02 && level[5].abs() < 0.02);
    g.hold("ArrowDown", 700.);
    let falling = flight(&g);
    assert!(falling[4] < -0.2 && falling[7] == 0.29, "{falling:?}");
}

#[test]
fn diving_into_the_lake_crashes_and_x_resets_the_plane() {
    let mut g = game();
    tap(&mut g, "KeyF");
    let spawn = flight(&g);
    tap(&mut g, "KeyL");
    g.hold("ArrowDown", 12000.);
    let hit = flight(&g);
    assert_eq!(hit[9], 5., "{hit:?}");
    assert_eq!(hit[6], 0.);
    g.hold("KeyW", 900.);
    assert_eq!(flight(&g), hit);
    tap(&mut g, "KeyX");
    assert_eq!(flight(&g), spawn);
}

#[test]
fn flight_control_and_turn_inertia_survive_restore() {
    let mut g = game();
    tap(&mut g, "KeyF");
    g.hold("KeyW", 12500.);
    g.key_down("KeyA");
    g.run(520.);
    let mut restored = game();
    restored.restore(&g.save().unwrap()).unwrap();
    for sim in [&mut g, &mut restored] {
        sim.run(600.);
        sim.key_up("KeyA");
        sim.run(300.);
    }
    assert_eq!(flight(&g), flight(&restored));
    assert_eq!(g.world().hash(), restored.world().hash());
}

#[test]
fn a_low_pass_intersects_the_skyline_before_ground_contact() {
    let mut g = game();
    tap(&mut g, "KeyF");
    tap(&mut g, "KeyL");
    // without the approach brake the plane levels off above the lake.
    g.run(115000.);
    let hit = flight(&g);
    assert!(hit[0] < 350. && hit[1] > 75. && hit[9] == 5., "{hit:?}");
}

#[test]
fn holding_up_levels_at_the_ceiling() {
    let mut g = game();
    tap(&mut g, "KeyF");
    g.hold("KeyW", 7000.);
    g.hold("ArrowUp", 68000.);
    let p = flight(&g);
    assert!(
        p[1] > 719. && p[1] <= 720. && p[8].abs() < 0.1 && p[9] == 2.,
        "{p:?}"
    );
}

#[test]
fn a_stalled_plane_drops_its_nose_and_recovers_under_power() {
    let mut g = game();
    tap(&mut g, "KeyF");
    g.hold("KeyW", 24500.);
    g.key_down("KeyS");
    for _ in 0..175 {
        g.run(100.);
        if flight(&g)[9] == 3. {
            break;
        }
    }
    g.run(300.);
    g.key_up("KeyS");
    let stall = flight(&g);
    assert!(
        stall[9] == 3. && stall[4] < -0.1 && stall[8] < -3.,
        "{stall:?}"
    );
    g.hold("KeyW", 3000.);
    let recovered = flight(&g);
    assert!(
        recovered[9] == 2. && recovered[6] > 21. && recovered[8].abs() < 0.5,
        "{recovered:?}"
    );
}

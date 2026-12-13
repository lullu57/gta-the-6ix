use exact_game::{Args, Sim};
use toronto_drive_logic::{Options, TorontoDrive};

fn launch(model: &str) -> (Sim<TorontoDrive>, Options) {
    let settings = Options {
        vehicle: model.to_owned(),
        ..Options::default()
    };
    let mut game = Sim::new(Options::default()).unwrap();
    game.bind(&settings.values(), None).unwrap();
    game.key_down("KeyW");
    game.run(1300.);
    game.key_up("KeyW");
    (game, settings)
}

fn fields(game: &Sim<TorontoDrive>) -> Vec<f32> {
    game.world()
        .published("pose")
        .unwrap()
        .as_str()
        .unwrap()
        .split(',')
        .map(|x| x.parse().unwrap())
        .collect()
}

#[test]
fn garage_cars_have_independent_powertrains() {
    let speed = |model: &str| fields(&launch(model).0)[7];
    let speeds = ["trail", "sedan", "gt", "track"].map(speed);
    assert!(speeds.windows(2).all(|s| s[1] > s[0] + 0.6), "{speeds:?}");
}

#[test]
fn a_nearby_car_can_take_one_impulse_and_repairs_require_stopping() {
    let (mut game, mut settings) = launch("gt");
    let pose = fields(&game);
    let damage =
        |g: &Sim<TorontoDrive>| g.world().published("damage").unwrap().as_number().unwrap();
    for invalid in ["0,100,100,0,-1,0,0", "1,0,0,NaN,0,0,0", "2,0"] {
        settings.traffic = invalid.to_owned();
        game.bind(&settings.values(), None).unwrap();
        game.run(18.);
        assert_eq!(damage(&game), 0.);
    }
    settings.traffic = format!("3,{},{},0,-1,0,4", pose[0], pose[1] - 3.);
    game.bind(&settings.values(), None).unwrap();
    game.run(18.);
    let after = fields(&game)[7];
    let loss = damage(&game);
    assert!(after < pose[7] - 4. && loss > 0.);
    settings.vehicle = "gt,1".into();
    game.bind(&settings.values(), None).unwrap();
    game.run(50.);
    assert_eq!(damage(&game), loss);
    assert!((fields(&game)[7] - after).abs() < 1.);
    game.key_down("Space");
    game.run(1400.);
    assert_eq!(damage(&game), 0.);
}

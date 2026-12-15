// Pixel landscape, drawn at its native resolution
function paint(canvas, scene) {
  const w = canvas.width,
    h = canvas.height,
    c = canvas.getContext("2d");
  let seed = 321;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function box(x, y, a, b, color) {
    c.fillStyle = color;
    c.fillRect(Math.floor(x), Math.floor(y), Math.round(a), Math.round(b));
  }
  function dot(x, y, color) {
    box(x, y, 1, 1, color);
  }
  function sky(colors) {
    const g = c.createLinearGradient(0, 0, 0, h);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    box(0, 0, w, h, g);
  }
  function ball(x, y, r, col) {
    for (let j = -r; j <= r; j++) {
      let n = Math.round(Math.sqrt(r * r - j * j));
      box(x - n, y + j, 2 * n + 1, 1, col);
    }
  }
  function star(x, y, col, s = 2) {
    box(x - s, y, s * 2 + 1, 1, col);
    box(x, y - s - 1, 1, s * 2 + 3, col);
    if (s > 2) box(x - 1, y - 1, 3, 3, col);
  }
  function sprite(x, y, rows, palette) {
    rows.forEach((row, j) =>
      [...row].forEach((p, i) => {
        if (palette[p]) dot(x + i, y + j, palette[p]);
      }),
    );
  }
  function pine(x, y, n, col, light) {
    box(x - 1, y - n, 2, n + 2, col);
    for (let i = 1; i < n - 2; i++) {
      let t = (i % n) / n,
        a = Math.ceil(
          t * n * (0.11 + (0.09 * (i % (n / 5))) / (n / 5)) + rand() * 1.2,
        );
      if (i % 7 == 0) a -= 2;
      box(x - a, y - n + i, 2 * a, 1, col);
      if (rand() < 0.6)
        box(
          x - a,
          y - n + i,
          Math.ceil(rand() * Math.max(a * 0.6, 1)),
          1,
          light,
        );
      if (rand() < 0.35) dot(x + a, y - n + i + 1, col);
    }
  }
  const ink = "#302657";
  if (scene === "banner") {
    sky(["#8a89ef", "#cabafb", "#ffe3de", "#ffc58c", "#8462ce"]);
    for (let i = 0; i < 58; i++) dot(72 + rand() * 310, rand() * 32, "#fffbea");
    for (let [x, y] of [
      [136, 17],
      [284, 18],
      [331, 8],
      [98, 37],
      [221, 8],
    ])
      star(x, y, "#fffce4", 1);
    function cloud(x, y, r) {
      for (let i = 0; i < r * 3; i++) {
        let t = rand(),
          a = x + t * 5 * r,
          b =
            (Math.sin(t * 3.14) * 0.72 + 0.1 + rand() * 0.4) *
            r *
            (0.45 + rand() * 0.6);
        let color = y < 23 ? "#ffedec" : "#fff4dd";
        for (let j = 0; j < b; j++) {
          let l = Math.sqrt(b * b - j * j);
          box(
            a - l,
            y - j,
            2 * l + 2,
            1,
            j > b * 0.75
              ? color
              : j > b * 0.47
                ? "#ffdadf"
                : j > b * 0.26
                  ? "#f9c9e4"
                  : "#f3bce1",
          );
        }
      }
      for (let i = 0; i < 6; i++)
        box(
          x + rand() * r * 4 - r,
          y + rand() * 4,
          rand() * r * 2 + 2,
          1,
          "#ffe6d8",
        );
    }
    cloud(55, 29, 16);
    cloud(102, 36, 15);
    cloud(156, 31, 7);
    cloud(191, 19, 6);
    cloud(270, 32, 9);
    cloud(304, 24, 14);
    cloud(350, 21, 21);
    cloud(253, 10, 3);
    for (let i = 0; i < 14; i++)
      box(140 + rand() * 150, 30 + rand() * 13, rand() * 22, 1, "#ffeada");
    ball(224, 40, 15, "#ffebbd66");
    ball(224, 40, 12, "#fffbd7");
    for (let i = 0; i < 5; i++) box(204 + i * 3, 42 + i * 3, 26, 1, "#ffe4c1");
    function ridge(points, col, shine, rough) {
      let noise = 0;
      for (let k = 1; k < points.length; k++) {
        let [x1, y1] = points[k - 1],
          [x2, y2] = points[k];
        for (let i = x1; i < x2; i++) {
          noise = noise * 0.78 + (rand() - 0.5) * rough;
          let j = y1 + ((y2 - y1) * (i - x1)) / (x2 - x1) + noise;
          box(i, j, 1, 100, col);
          if ((y1 < y2 && i < 225) || (y1 > y2 && i >= 225))
            box(i, j, 1, 1 + rand() * 4, shine);
        }
      }
    }
    ridge(
      [
        [0, 28],
        [125, 38],
        [141, 32],
        [160, 44],
        [180, 34],
        [187, 39],
        [191, 38],
        [210, 50],
        [223, 52],
        [235, 48],
        [254, 34],
        [262, 39],
        [270, 32],
        [290, 43],
        [319, 28],
        [348, 40],
        [390, 20],
      ],
      "#cc9fdd",
      "#ffdbcf",
      1.4,
    );
    ridge(
      [
        [0, 40],
        [100, 34],
        [118, 44],
        [140, 39],
        [155, 49],
        [164, 44],
        [197, 55],
        [216, 57],
        [232, 55],
        [264, 46],
        [283, 35],
        [293, 39],
        [315, 26],
        [324, 34],
        [368, 19],
        [390, 39],
      ],
      "#a68add",
      "#e3b6e4",
      1.6,
    );
    ridge(
      [
        [0, 54],
        [98, 36],
        [136, 55],
        [145, 51],
        [184, 58],
        [222, 65],
        [259, 57],
        [276, 48],
        [292, 51],
        [326, 32],
        [342, 35],
        [390, 21],
      ],
      "#8575cb",
      "#b59be5",
      1.4,
    );
    for (let i = 0; i < 40; i++) {
      let r = i / 40;
      box(
        0,
        61 + i,
        w,
        1,
        "hsl(" + (258 - 35 * r) + " 75% " + (81 - 17 * r) + "%)",
      );
      for (let j = 0; j < 7; j++)
        box(
          115 + rand() * 200,
          61 + i,
          rand() * 14 + 1,
          1,
          rand() < 0.5 ? "#ffe3ec99" : "#a392ec",
        );
      let a = rand() * 16 + i * 0.6;
      box(
        221 - a / 2 + rand() * 10 - 5,
        61 + i,
        a,
        1,
        i % 3 === 1 ? "#fff8cd" : "#ffcdba",
      );
    }
    for (let side of [-1, 1]) {
      for (let i = 0; i < (side === -1 ? 197 : 116); i++) {
        let x = 223 + side * (i + 27),
          y = 61 - Math.pow(i / 116, 2) * 23 + Math.sin(i * 0.15) * 2;
        box(x, y, 1, 63 + i / 14 - y, "#6757b2");
        box(x, 63 + i / 14, 1, rand() * 5, "#9180da");
        if (rand() < 0.45)
          pine(x, y + 1, rand() * i * 0.09 + 2, "#6757b2", "#8774cf");
      }
    }
    for (let i = 0; i < 191; i++) {
      let y = Math.floor(47 + i * 0.27 + Math.sin(i * 0.1) * 1.7);
      box(i, y, 1, 100, "#493991");
      if (i % 4 === 0) pine(i, y + 2, 5 + rand() * 12, "#504296", "#6862c6");
    }
    for (let i = 0; i < 68; i++) {
      let x = 278 + rand() * 110,
        y = 77 - (x - 278) * 0.1;
      pine(x, y, 6 + (x - 278) * rand() * 0.53, "#463e92", "#6551ad");
    }
    for (let [x, y, n] of [
      [128, 85, 28],
      [138, 89, 24],
      [153, 95, 18],
      [170, 97, 20],
      [181, 100, 16],
      [327, 85, 42],
      [341, 83, 58],
      [363, 84, 84],
      [376, 85, 72],
    ])
      pine(x, y, n, "#302963", "#594599");
    for (let i = 0; i < 148; i++) {
      let x = 236 + i,
        y = 81 - i * 0.11 + Math.sin(i * 0.1) * 2 + rand() * 1.7;
      if (i < 19) y += Math.floor((19 - i) / 5) * 5;
      box(x, y, 1, 32, "#292355");
      box(x, y, 1, 4 + rand() * 5, "#473483");
      box(x, y - 1, 1, 2, rand() > 0.38 ? "#ef91be" : "#f7bad3");
      if (rand() > 0.4) box(x, y - 2, 1, rand() * 5 + 1, "#aa60be");
    }
    for (let i = 0; i < 125; i++) {
      let x = 244 + rand() * 138,
        y = 81 + rand() * 25 - (x - 251) * 0.09;
      box(x, y, 2 + rand() * 3, 1, rand() > 0.45 ? "#7441a4" : "#392b70");
    }
    for (let i = 0; i < 64; i++) {
      let x = 300 + rand() * 90,
        y = 76 + rand() * 26 - (x - 300) * 0.12;
      box(x, y, 1, 4, "#7247af");
      box(x - 1, y, 2, 2, ["#ff9abf", "#ffdc9f", "#b67fe9"][i % 3]);
    }
    sprite(
      253,
      43,
      [
        ".............##...#",
        "..........DGGGD##DD#",
        "........DGHHGGGGGDDD#",
        ".......DHHGGGGGGGGDDD#",
        ".....DDGGGGGGGGGGGDDD#",
        "......DGGGDDGGDDDDDDD#",
        ".....DGGDDDDDDDDDDDDDD#",
        "....DDDDDDSDDDDDDDDDDD#",
        ".....DD#SSSDDDDDDDDDD#",
        "......SPS#SSDDDDDDDDD#",
        "......SPS#SSSPSDDDDD#",
        ".....SSSSSSSSPSDDDDD#",
        "......SSSSSSSSDDDD#",
        ".......SSSSSDDDDDDD#",
        "........DDSSSS#DD####",
        ".......#YWWPPPWWWWWP#",
        "......#WPPUUPPPPPPUUU#",
        ".....#YPUPPPPUUUUUUVU#",
        ".....#YUUHHUUUUUUUVV#",
        "....#YPUUH##VVVVVVV##",
        "....#PPUU#GGAAGGGGGG#",
        "...#YPUUU#AAAGGGGGGHD#",
        "...#PUUUU#GAAHHHHHHHD#",
        "...#PUUUU#AGGHGGGGGHD#",
        "..#PPUUVV#GGGHGYYGGHD#",
        "..#PUUUVV#GGGHGYYGGHD#",
        ".#PPUUVVV#GDHHHHHHHHD#",
        ".#YPUUUVV#HDDGGGGGGDD#",
        ".#YPUUVVVV#HHHHHHHHD#",
        ".#PPUUVVVVV#########",
        "#SS#HVVVVVVVVVVVVVV#",
        "#SS#DDDDDDDDDDDDDDDD#",
        "###DDDDDDDDDDDDDDDD#",
        "...################",
      ],
      {
        "#": "#211c47",
        D: "#2e2557",
        G: "#514080",
        H: "#74579b",
        S: "#ffba91",
        P: "#f899a3",
        W: "#ffccad",
        U: "#9761ea",
        V: "#6042b6",
        A: "#a275ae",
        Y: "#ffe29e",
      },
    );
    sprite(
      278,
      62,
      [
        ".#.....#",
        ".W#...#W",
        ".WW###WW",
        "#WSWWWWS#",
        "#WWWWWWW#",
        "#DWWDWWW#",
        "#WSPWWWW#",
        ".WWWWWSS#",
        "..#SSSSSW#",
        "..#WWWWWW#",
        ".#WWWWWWWW#",
        ".#WWWWWWSS#..##",
        ".#WWWWWWSS#.#WW#",
        ".#WWWWSSSS##WW#",
        ".WWSSSSSWWWWW#",
        "..###########",
      ],
      { "#": ink, W: "#fff5e1", S: "#e6b9cd", P: "#f17e8b", D: ink },
    );
    for (let [x, y, k] of [
      [195, 22, 1],
      [204, 26, 0],
      [245, 17, 0],
      [252, 12, 1],
    ]) {
      box(x, y, 2, 1, ink);
      dot(x + 2, y + 1, ink);
      box(x + 3, y, 2, 1, ink);
      if (k) {
        dot(x - 1, y - 1, ink);
        dot(x + 5, y - 1, ink);
      }
    }
    return;
  }
  if (scene === "avatar") {
    sky(["#a090f7", "#f4c6ee"]);
    sprite(
      2,
      2,
      [
        ".......###",
        "....#########",
        "...##NNN######",
        "..##NN#########",
        "..##############",
        ".####W#####W####",
        ".###WWWW#WWWW###",
        ".##WWWWWWWWWWW##",
        ".#SWDDWWWWDDWW##",
        ".WSWDDWWWWDDWWWS",
        ".WSWWWWWWWWWWWWS",
        "..#WPPWWWWWPPW#",
        "...WWWWDDWWWWW",
        "....##WWWWWW##",
        "...UVUUSSSSUUVU",
        "..UVVUUWWWWUUVVU",
        ".UVVVVUWWWWUVVVVU",
      ],
      {
        "#": "#252043",
        N: "#403163",
        W: "#ffdaa6",
        S: "#faab86",
        P: "#fc9081",
        U: "#a586ff",
        V: "#6555ca",
        D: "#312247",
      },
    );
    return;
  }
  if (scene === "logo") {
    for (let i = 0; i < 8; i++) {
      box(
        1 + i,
        12 + i,
        20 - i * 2,
        1,
        [
          "#baa3ff",
          "#a893ff",
          "#7154de",
          "#7056dd",
          "#533abd",
          "#5036a6",
          "#4436a8",
          "#332680",
        ][i],
      );
    }
    box(3, 11, 16, 2, "#7255ed");
    box(6, 10, 11, 2, "#977aff");
    pine(10, 11, 11, "#5640ca", "#9780ff");
    pine(15, 12, 6, "#4439af", "#c199ff");
    star(18, 3, "#ffb32e", 1);
    return;
  }
}

export { paint };

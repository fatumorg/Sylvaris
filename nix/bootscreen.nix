{
  lib,
  runCommand,
  librsvg,
  makeFontsConf,
  figtree,
  python3,
  colors ? { },
  font ? "Figtree",
  fontPackage ? figtree,
}:
let
  palette = {
    base = "#181310";
    surface = "#281f1a";
    text = "#e7dac6";
    textSoft = "#d3b9a1";
    textDim = "#b2967b";
    accent = "#c9702f";
    accentHi = "#e0955c";
    danger = "#d9674a";
  }
  // colors;
  ordered = lib.toLower (
    lib.concatMapStrings (name: lib.removePrefix "#" palette.${name}) [
      "base"
      "surface"
      "text"
      "textSoft"
      "textDim"
      "accent"
      "accentHi"
      "danger"
    ]
  );
in
runCommand "sylvaris-bootscreen"
  {
    nativeBuildInputs = [
      librsvg
      (python3.withPackages (p: [ p.pillow ]))
    ];
    FONTCONFIG_FILE = makeFontsConf { fontDirectories = [ fontPackage ]; };
    meta = {
      description = "Boot screen that asks for the disk passphrase in the style of Sylvaris";
      license = lib.licenses.mit;
      platforms = lib.platforms.linux;
    };
  }
  ''
    export XDG_CACHE_HOME=$TMPDIR
    art=$out/share/sylvaris-bootscreen
    mkdir -p "$art"
    draw() {
      for size in 100 150 200; do
        rsvg-convert --zoom "$((size / 100)).$((size % 100))" "$1" -o layer.png
        python3 ${./bootscreen/mask.py} layer.png "$art/$2-$size"
      done
    }
    layer() {
      sed -e "s/@$1@/inline/" -e "s/@font@/${font}/" -e 's/@[a-zA-Z]*@/none/' ${./bootscreen/card.svg} > layer.svg
      draw layer.svg "$2"
    }
    draw ${./bootscreen/backdrop.svg} accent.glow
    draw ${./bootscreen/dot.svg} text.dot
    layer surface surface.card-1
    layer text text.card-2
    layer accentHi accentHi.card-3
    layer textSoft textSoft.card-4
    layer base base.card-5
    layer edge accent.edge
    layer edge danger.edge-wrong
    substitute ${./bootscreen/sylvaris.script} "$art/sylvaris.script" --replace-fail @font@ ${lib.escapeShellArg font}
    cp ${./bootscreen/tint.sh} "$art/tint.sh"
    cp ${./bootscreen/apply.sh} "$art/apply.sh"
    bash "$art/tint.sh" "$art" ${ordered} "$out/share/plymouth/themes/sylvaris"
    ! grep -RIEn '@[a-zA-Z]+@' "$out/share/plymouth"
  ''

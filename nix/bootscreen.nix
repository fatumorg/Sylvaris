{
  lib,
  runCommand,
  librsvg,
  makeFontsConf,
  figtree,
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
  channel = hex: at: toString (lib.fromHexString (builtins.substring at 2 hex) / 255.0);
  rgb = hex: "${channel hex 1}, ${channel hex 3}, ${channel hex 5}";
  fill =
    show: extra:
    lib.concatStringsSep " " (
      lib.mapAttrsToList (k: v: "--replace-quiet @${k}@ ${lib.escapeShellArg v}") (
        lib.mapAttrs (_: show) palette // { inherit font; } // extra
      )
    );
  same = v: v;
in
runCommand "sylvaris-bootscreen"
  {
    nativeBuildInputs = [ librsvg ];
    FONTCONFIG_FILE = makeFontsConf { fontDirectories = [ fontPackage ]; };
    meta = {
      description = "Boot screen that asks for the disk passphrase in the style of Sylvaris";
      license = lib.licenses.mit;
      platforms = lib.platforms.linux;
    };
  }
  ''
    export XDG_CACHE_HOME=$TMPDIR
    dir=$out/share/plymouth/themes/sylvaris
    mkdir -p "$dir"
    draw() {
      substitute "$1" "$2.svg" "''${@:3}"
      rsvg-convert "$2.svg" -o "$dir/$2.png"
    }
    draw ${./bootscreen/backdrop.svg} backdrop ${fill same { }}
    draw ${./bootscreen/dot.svg} dot ${fill same { }}
    draw ${./bootscreen/card.svg} card ${fill same { edge = palette.accent; }}
    draw ${./bootscreen/card.svg} card-wrong ${fill same { edge = palette.danger; }}
    substitute ${./bootscreen/sylvaris.script} "$dir/sylvaris.script" ${fill rgb { }}
    ! grep -REn '@[a-zA-Z]+@' "$dir" ./*.svg
    cat > "$dir/sylvaris.plymouth" <<EOF
    [Plymouth Theme]
    Name=Sylvaris
    Description=Asks for the disk passphrase in the style of Sylvaris
    ModuleName=script

    [script]
    ImageDir=$dir
    ScriptFile=$dir/sylvaris.script
    EOF
  ''

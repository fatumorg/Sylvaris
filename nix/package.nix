{
  lib,
  stdenvNoCC,
  makeWrapper,
  callPackage,
  sylstack ? callPackage ./sylstack.nix { },
  wlr-randr,
  brightnessctl,
  ddcutil,
  wayvnc,
  openssl,
  iproute2,
  wlsunset,
  networkmanager,
  pulseaudio,
  wl-clipboard,
  udisks,
  libarchive,
  _7zz,
  coreutils,
  procps,
  util-linux,
  pipewire,
  python3,
  curl,
  libnotify,
  glib,
  grim,
  slurp,
  wf-recorder,
  ffmpeg,
  wtype,
  dconf,
  xrdb,
  cava,
  git,
  qt6,
  kdePackages,
  sylvarisParts ? { },
  commit ? "unknown",
}:

let
  python = python3.withPackages (ps: [
    ps.cryptography
    ps.pygobject3
  ]);
  partTools = {
    bar = [
      pulseaudio
      pipewire
      python
      libnotify
    ];
    center = [
      wlr-randr
      brightnessctl
      ddcutil
      wayvnc
      openssl
      iproute2
      networkmanager
      wlsunset
      pulseaudio
      pipewire
      python
      libnotify
      wl-clipboard
    ];
    clock = [
      pipewire
      python
      libnotify
      curl
    ];
    deck = [ ];
    diver = [
      pipewire
      python
      libnotify
    ];
    media = [
      pulseaudio
      pipewire
      python
    ];
    notify = [ ];
    pad = [ ];
    paper = [ ];
    power = [ ];
    lock = [ glib ];
    polkit = [ ];
    clip = [ wl-clipboard ];
    emoji = [ wtype ];
    island = [
      wtype
      wl-clipboard
      libnotify
    ];
    viewer = [
      wl-clipboard
      glib
    ];
    files = [
      libnotify
      util-linux
      wl-clipboard
      glib
      python
      udisks
    ];
    archive = [
      libarchive
      _7zz
      python
    ];
    widgets = [ cava ];
    notes = [ ];
    top = [
      python
      util-linux
    ];
    access = [ ];
    cursor = [
      python
      dconf
      xrdb
    ];
    keyboard = [ ];
    fatest = [ ];
    rgb = [ python ];
    temp = [ ];
    companions = [ python ];
    plugins = [ git ];
    sync = [
      python
      procps
    ];
    capture = [
      grim
      slurp
      wf-recorder
      ffmpeg
      wl-clipboard
      libnotify
      pulseaudio
    ];
    switcher = [ ];
    settings = [
      wlsunset
      pipewire
      python
      libnotify
      curl
    ];
    theme = [ ];
  };
  tools = lib.unique (
    [
      sylstack
      coreutils
      procps
    ]
    ++ lib.concatLists (lib.mapAttrsToList (name: lib.optionals (sylvarisParts.${name} or true)) partTools)
  );
in
stdenvNoCC.mkDerivation {
  pname = "sylvaris";
  version = "1.12.0";

  src = lib.fileset.toSource {
    root = ../.;
    fileset = lib.fileset.unions [
      ../shell
      ../bin
      ../share
    ];
  };

  nativeBuildInputs = [ makeWrapper ];

  installPhase = ''
    runHook preInstall
    mkdir -p $out/share/sylvaris
    cp -r shell/. $out/share/sylvaris/
    printf '%s\n' ${lib.escapeShellArg commit} > $out/share/sylvaris/COMMIT
    install -Dm755 bin/sylvaris $out/bin/sylvaris
    install -Dm644 -t $out/share/applications share/applications/*.desktop
    install -Dm644 share/icons/hicolor/scalable/apps/sylvaris-files.svg $out/share/icons/hicolor/scalable/apps/sylvaris-files.svg
    install -Dm644 share/icons/hicolor/scalable/apps/sylvaris-archive.svg $out/share/icons/hicolor/scalable/apps/sylvaris-archive.svg
    install -Dm644 share/icons/hicolor/scalable/apps/sylvaris-notes.svg $out/share/icons/hicolor/scalable/apps/sylvaris-notes.svg
    wrapProgram $out/bin/sylvaris \
      --set-default SYLVARIS_DIR $out/share/sylvaris \
      --prefix PATH : ${lib.makeBinPath tools} \
      --prefix QML_IMPORT_PATH : ${qt6.qtmultimedia}/lib/qt-6/qml:${kdePackages.syntax-highlighting}/lib/qt-6/qml \
      --prefix QT_PLUGIN_PATH : ${qt6.qtmultimedia}/lib/qt-6/plugins:${qt6.qtimageformats}/lib/qt-6/plugins
    runHook postInstall
  '';

  passthru = {
    parts = builtins.attrNames partTools;
    inherit sylstack;
  };

  meta = {
    description = "Modular Wayland desktop shell for Hyprland, niri and sway, built with Qt Quick on SylStack";
    homepage = "https://sylvaris.fatum.cc";
    changelog = "https://github.com/fatumorg/Sylvaris/blob/main/CHANGELOG.md";
    license = lib.licenses.mit;
    platforms = lib.platforms.linux;
    mainProgram = "sylvaris";
  };
}

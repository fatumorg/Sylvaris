self:
{
  config,
  lib,
  pkgs,
  ...
}:
let
  cfg = config.programs.sylvaris;
  greet = cfg.greeter;
  json = pkgs.formats.json { };
  package = self.packages.${pkgs.stdenv.hostPlatform.system}.sylvaris;
  configDir = "/etc/sylvaris-greet";
  shared = "/var/lib/sylvaris-greet/shared";
  screen = pkgs.callPackage ./bootscreen.nix { inherit (cfg.bootScreen) colors; };
  screenArt = "${screen}/share/sylvaris-bootscreen";
  swayConfig = pkgs.writeText "sylvaris-greet-sway.conf" ''
    default_border none
    ${greet.swayConfig}
    exec "${lib.getExe' package "sylvaris"} greet; ${lib.getExe' pkgs.sway "swaymsg"} exit"
  '';
  launch = pkgs.writeShellScript "sylvaris-greet" ''
    ${lib.concatStrings (lib.mapAttrsToList (k: v: "export ${k}=${lib.escapeShellArg v}\n") greet.environment)}
    export XDG_CONFIG_HOME=${configDir}
    export SYLVARIS_GREET_STATE=/var/lib/sylvaris-greet
    export SYLVARIS_GREET_SHARED=${shared}
    export SYLVARIS_GREET_SESSIONS=${config.services.displayManager.sessionData.desktops}/share/wayland-sessions
    ${lib.optionalString (greet.user != "") "export SYLVARIS_GREET_USER=${lib.escapeShellArg greet.user}"}
    ${lib.optionalString (greet.session != "") "export SYLVARIS_GREET_SESSION=${lib.escapeShellArg greet.session}"}
    ${lib.optionalString (greet.wallpaper != null) "export SYLVARIS_GREET_WALLPAPER=${greet.wallpaper}"}
    exec ${lib.getExe' pkgs.sway "sway"} --unsupported-gpu --config ${swayConfig}
  '';
in
{
  options.programs.sylvaris = {
    fonts.enable = lib.mkOption {
      type = lib.types.bool;
      default = true;
      description = "Install the fonts the built-in styles use: Figtree, Public Sans, Lexend, Monaspace, Source Serif, IBM Plex, Geist, Orbitron, Departure Mono, Fraunces, Inter and JetBrains Mono Nerd Font.";
    };

    lock.enable = lib.mkOption {
      type = lib.types.bool;
      default = true;
      description = "Add the sylvaris PAM service that SylLock checks passwords with.";
    };

    cameraSwitch.enable = lib.mkEnableOption "switching USB cameras off and on for members of the users group, used by sylvaris privacy";

    fileChooser.enable = lib.mkEnableOption "SylFiles as the open and save dialog of every app that asks the desktop portal, through xdg-desktop-portal-termfilechooser";

    vaults.enable = lib.mkEnableOption "udisks with VeraCrypt support, so SylFiles can open VeraCrypt files and drives";

    bootScreen = {
      enable = lib.mkEnableOption "a boot screen in the style of Sylvaris that asks for the passphrase of encrypted disks, through Plymouth";

      colors = lib.mkOption {
        type = lib.types.attrsOf (lib.types.strMatching "#[0-9a-fA-F]{6}");
        default = { };
        example = {
          base = "#16070d";
          accent = "#9b1743";
        };
        description = "Colors of a Sylvaris theme: base, surface, text, textSoft, textDim, accent, accentHi and danger. The ones left out come from the default theme.";
      };

      followTheme = lib.mkOption {
        type = lib.types.bool;
        default = greet.enable;
        defaultText = lib.literalExpression "config.programs.sylvaris.greeter.enable";
        description = "Use the colors of the theme you last used, stored in a UEFI variable at shutdown. Needs SylGreet and a UEFI system; colors is used until a theme is stored.";
      };
    };

    greeter = {
      enable = lib.mkEnableOption "SylGreet as the greetd login screen, running in sway on every screen";

      user = lib.mkOption {
        type = lib.types.str;
        default = "";
        description = "User picked on the first start; afterwards the last user who logged in is picked.";
      };

      session = lib.mkOption {
        type = lib.types.str;
        default = "";
        example = "hyprland";
        description = "Wayland session file name (without .desktop) picked on the first start.";
      };

      wallpaper = lib.mkOption {
        type = lib.types.nullOr lib.types.path;
        default = null;
        description = "Image behind the login screen; defaults to the wallpaper of the theme you last used.";
      };

      swayConfig = lib.mkOption {
        type = lib.types.lines;
        default = "";
        example = "output eDP-1 disable\ninput * xkb_layout pl";
        description = "Extra sway config for the login screen, such as outputs to turn off or the keyboard layout.";
      };

      environment = lib.mkOption {
        type = lib.types.attrsOf lib.types.str;
        default = { };
        example = {
          WLR_NO_HARDWARE_CURSORS = "1";
        };
        description = "Environment for the login screen's sway, for example what an NVIDIA card needs.";
      };

      shareGroup = lib.mkOption {
        type = lib.types.str;
        default = "users";
        description = "Group whose members' Sylvaris copies their current theme, wallpaper and avatar to the login screen.";
      };

      settings = lib.mkOption {
        type = json.type;
        default = { };
        description = "config.json for the login screen, for example glass settings.";
      };

    };
  };

  config = lib.mkMerge [
    (lib.mkIf cfg.fonts.enable {
      fonts.packages = import ./fonts.nix pkgs;
    })
    (lib.mkIf cfg.lock.enable {
      security.pam.services.sylvaris = { };
    })
    (lib.mkIf cfg.cameraSwitch.enable {
      services.udev.extraRules = ''
        ACTION=="add", SUBSYSTEM=="usb", ENV{DEVTYPE}=="usb_interface", ATTR{bInterfaceClass}=="0e", RUN+="${lib.getExe' pkgs.coreutils "chgrp"} users /sys%p/../authorized", RUN+="${lib.getExe' pkgs.coreutils "chmod"} g+w /sys%p/../authorized"
      '';
    })
    (lib.mkIf cfg.fileChooser.enable {
      xdg.portal = {
        enable = true;
        extraPortals = [ pkgs.xdg-desktop-portal-termfilechooser ];
        config = lib.genAttrs [ "common" "hyprland" "sway" "niri" ] (_: {
          "org.freedesktop.impl.portal.FileChooser" = lib.mkForce [ "termfilechooser" ];
        });
      };
      environment.etc."xdg/xdg-desktop-portal-termfilechooser/config".text = ''
        [filechooser]
        cmd=${lib.getExe' package "sylvaris"} choose
        default_dir=$HOME
        create_help_file=0
        open_mode=suggested
        save_mode=suggested
      '';
      environment.sessionVariables = {
        GTK_USE_PORTAL = "1";
        GDK_DEBUG = "portals";
      };
    })
    (lib.mkIf cfg.vaults.enable {
      services.udisks2.enable = true;
      environment.etc."udisks2/tcrypt.conf".text = "";
    })
    (lib.mkIf cfg.bootScreen.enable {
      boot.plymouth = {
        enable = true;
        theme = "sylvaris";
        themePackages = [ screen ];
        font = "${pkgs.figtree}/share/fonts/opentype/Figtree-Regular.otf";
        extraConfig = "UseSimpledrm=1";
      };
    })
    (lib.mkIf (cfg.bootScreen.enable && cfg.bootScreen.followTheme) {
      assertions = [
        {
          assertion = greet.enable;
          message = "programs.sylvaris.bootScreen.followTheme needs programs.sylvaris.greeter.enable, which shares your theme.";
        }
      ];
      boot.initrd.systemd = {
        storePaths = [
          screenArt
          (lib.getExe pkgs.bash)
        ];
        services.plymouth-start.preStart = lib.mkAfter ''
          ${lib.getExe' pkgs.coreutils "timeout"} 5 ${lib.getExe pkgs.bash} ${screenArt}/apply.sh load ${screenArt} || true
        '';
      };
      systemd.services.sylvaris-boot-colors =
        let
          save = "-${lib.getExe pkgs.bash} ${screenArt}/apply.sh save ${screenArt} ${shared}";
        in
        {
          description = "Keep the boot screen in the colors of your Sylvaris theme";
          wantedBy = [ "multi-user.target" ];
          before = [
            "plymouth-halt.service"
            "plymouth-kexec.service"
            "plymouth-poweroff.service"
            "plymouth-reboot.service"
          ];
          path = [
            pkgs.jq
            pkgs.e2fsprogs
          ];
          unitConfig.RequiresMountsFor = shared;
          serviceConfig = {
            Type = "oneshot";
            RemainAfterExit = true;
            ExecStart = save;
            ExecStop = save;
            TimeoutSec = 10;
          };
        };
    })
    (lib.mkIf greet.enable {
      services.displayManager.enable = true;
      services.greetd = {
        enable = true;
        settings.default_session = {
          command = "${launch}";
          user = "greeter";
        };
      };
      systemd.tmpfiles.rules = [
        "d /var/lib/sylvaris-greet 0755 greeter greeter -"
        "d ${shared} 1775 greeter ${greet.shareGroup} -"
      ];
      environment.etc."sylvaris-greet/sylvaris/config.json".source = json.generate "sylvaris-greet-config.json" (
        {
          version = 1;
          greeterShare = "";
        }
        // greet.settings
      );
    })
  ];
}

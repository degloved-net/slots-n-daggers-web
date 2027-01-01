## slots & daggers web port

![](screenshot.png)

you need your own copy of [slots & daggers](https://store.steampowered.com/app/3631290/) (the windows version, steam can download it on linux) and [unity](https://unity.com/releases/editor/archive) 6000.2.12f1 with webgl build support

`recover.sh` takes your game folder. it puts the project in `work/project` and converts it for the web. the sounds are recorded from the game's own sound engine, which is what wine and mingw are for

`build.sh` makes `build/web` and `build/web-lite`, which is the same game for weak computers, without sound and with smaller textures. it also makes both as single html files you can open without a server, `build/slots-and-daggers.html` and `build/slots-and-daggers-lite.html`

```bash
bash scripts/recover.sh "/path/to/Slots and Daggers"
bash scripts/build.sh
```

if unity isn't in `~/Unity/Hub/Editor`, put `UNITY=/path/to/Unity` before the first command. paths are saved in gitignored `work`

when the game updates, run both again. save your changes as a patch first (see below), `recover.sh` starts over

if the build stops with `Segmentation fault`, run it again

needs linux and `curl tar xz unzip node jq git wine x86_64-w64-mingw32-gcc`

## changes

make changes in `work/project`, then run

```bash
bash scripts/add-patch.sh some-name
```

to add the patch
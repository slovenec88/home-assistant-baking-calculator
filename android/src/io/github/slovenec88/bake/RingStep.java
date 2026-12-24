package io.github.slovenec88.bake;

// A timer marks the end of a wait. Show the action due now, not the wait's title.
final class RingStep {
    final String title, instruction, next, clip;

    private RingStep(String title, String instruction, String next, String clip) {
        this.title = title;
        this.instruction = instruction;
        this.next = next;
        this.clip = clip;
    }

    static RingStep forTimer(String phase, boolean sl, String mode, boolean starter, boolean overnight, boolean more) {
        boolean pizza = "pizza".equals(mode);
        boolean bread = "sourdough".equals(mode) || "instant".equals(mode);
        switch (phase) {
            case "fold:Rest":
                return new RingStep(sl?"Prepogni testo":"Fold the dough",
                    sl?"Z mokro roko dvigni rob testa in ga zapogni čez sredino. Ponovi še na drugih treh straneh."
                      :"Lift one edge with a wet hand and fold it over the centre. Repeat on the other three sides.",
                    more ? (sl?"Testo pokrij do naslednjega pregiba.":"Cover the dough until the next fold.")
                         : (sl?"Testo pokrij in pusti, da še naprej vzhaja.":"Cover the dough and let it finish rising."), "fold");
            case "step:Autolyse":
                return new RingStep(sl?"Dodaj droži in sol":"Add starter and salt",
                    sl?"Z mokro roko stiskaj in prepogibaj testo, dokler v njem ni več prog droži."
                      :"Squeeze and fold with a wet hand until no streaks of starter remain.",
                    sl?"Pokrij skledo in začni meriti čas prvega vzhajanja.":"Cover the bowl and start timing the first rise.", null);
            case "step:Rest":
                if (pizza) return new RingStep(sl?"Oblikuj hlebčke":"Shape the dough balls",
                    sl?"Testo razdeli na porcije. Robove spodvihaj in vsako porcijo z dlanjo zaokroži."
                      :"Divide the dough. Tuck the edges under and roll each portion into a ball with a cupped hand.",
                    starter && overnight ? (sl?"Hlebčke pokrij in jih postavi v hladilnik.":"Cover the balls and refrigerate them.")
                        : (sl?"Hlebčke pokrij in pusti vzhajati na sobni temperaturi.":"Cover the balls and let them rise at room temperature."), null);
                if (bread) return new RingStep(sl?"Preveri testo":"Check the dough",
                    sl?"Rahlo premakni skledo. Če je testo opazno naraslo in se zatrese, oblikuj hlebec. Sicer mu daj še malo časa."
                      :"Nudge the bowl. If the dough has visibly risen and jiggles, shape the loaf. Otherwise give it more time.",
                    sl?"Hlebec položi v pomokano košarico s spojem navzgor in ga pokrij.":"Place the loaf seam up in a floured basket and cover it.", null);
                break;
            case "step:Chill":
                if (pizza) return new RingStep(sl?"Vzemi testo iz hladilnika":"Take the dough out of the fridge",
                    starter ? (sl?"Pokrite hlebčke pusti vzhajati na sobni temperaturi.":"Let the covered balls rise at room temperature.")
                        : (sl?"Testo naj se pokrito ogreje na sobni temperaturi.":"Let the covered dough warm up at room temperature."),
                    starter ? (sl?"Ko se hlebčki skoraj podvojijo, jih raztegni.":"Stretch the balls once they have nearly doubled.")
                        : (sl?"Ko se testo zmehča, ga razdeli in oblikuj hlebčke.":"Once soft, divide the dough and shape the balls."), null);
                return new RingStep(sl?"Vzemi testo iz hladilnika":"Take the dough out of the fridge",
                    sl?"Preveri, koliko je testo vzhajalo.":"Check how far the dough has risen.", "", null);
            case "step:Proof":
                if (pizza) return new RingStep(sl?"Raztegni testo":"Stretch the dough",
                    sl?"S prsti potiskaj zrak od sredine proti robu. Če se testo krči, ga pokrij in še malo počakaj."
                      :"Press outwards from the centre, leaving the rim untouched. If the dough springs back, cover it and wait a little.",
                    sl?"Pico obloži in jo speci v dobro ogreti pečici.":"Top the pizza and bake in a fully preheated oven.", "stretch");
                if (bread) return new RingStep(sl?"Preveri vzhajanje":"Check the rise",
                    sl?"S pomokanim prstom nežno pritisni v testo. Če se vdolbinica takoj poravna, naj testo še vzhaja."
                      :"Press gently with a floured finger. If the dent springs back immediately, let the dough rise longer.",
                    sl?"Ko se vdolbinica počasi vrača, hlebec zareži in ga daj v ogreto pečico.":"When the dent springs back slowly, score the loaf and put it in the preheated oven.", "poke");
                break;
            case "step:Bake":
                if (pizza) return new RingStep(sl?"Preveri pico":"Check the pizza",
                    sl?"Privzdigni rob in poglej, ali je tudi dno zapečeno.":"Lift the edge to see whether the base has browned too.",
                    sl?"Ko je pečena, pico vzemi iz pečice in jo nareži.":"Once baked, take the pizza out and slice it.", null);
                if (bread) return new RingStep(sl?"Preveri kruh":"Check the bread",
                    sl?"Poglej, ali je skorja enakomerno zapečena.":"Check that the crust is evenly browned.",
                    sl?"Pečen kruh naj se pred rezanjem ohladi na rešetki.":"Let the baked loaf cool on a rack before slicing.", null);
                return new RingStep(sl?"Preveri pečico":"Check the oven","","",null);
            case "test":
                return new RingStep(sl?"Preizkus alarma":"Test alarm","","",null);
        }
        // Older timers may have no recipe snapshot.
        return new RingStep(sl?"Preveri testo":"Check the dough","","",null);
    }
}

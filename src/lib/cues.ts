// What matters in the execution, in three short lines per movement. The first rule that
// fits the exercise's library id counts; cues.test.ts makes sure every exercise has one.

const RULES: [RegExp, [string, string, string]][] = [
  // legs
  [/^Hack_Squat/, ['Rücken und Hüfte bleiben am Polster', 'Knie zeigen in Richtung der Zehen', 'Tief gehen, oben die Knie nicht durchdrücken']],
  [/Leg_Press_Machine/, ['Nur die Fußballen stehen auf der Platte', 'Fersen weit zurücksinken lassen', 'Oben kurz halten, Knie fast gestreckt lassen']],
  [/leg_press|Leg_Press/i, ['Unterer Rücken bleibt am Polster', 'Knie weit beugen, in Richtung der Zehen', 'Oben die Knie nicht durchdrücken']],
  [/Box_Squat/, ['Hüfte weit nach hinten schieben', 'Leicht aufsetzen, nicht fallen lassen', 'Spannung halten und über die Fersen aufstehen']],
  [/Split_Squat|split_squat/, ['Vorderer Fuß steht fest, Druck auf der Ferse', 'Gerade nach unten sinken, bis das hintere Knie fast den Boden berührt', 'Über das vordere Bein nach oben drücken']],
  [/Lunge|lunge/, ['Großer Schritt, Oberkörper bleibt aufrecht', 'Hinteres Knie sinkt bis knapp über den Boden', 'Über die vordere Ferse zurück in den Stand']],
  [/Step_Ups/, ['Der ganze Fuß steht auf der Bank', 'Mit dem oberen Bein drücken, nicht vom Boden abspringen', 'Langsam wieder absteigen']],
  [/Squat/, ['Füße etwa schulterbreit, Zehen leicht nach außen', 'Knie folgen den Zehen, Rücken bleibt gerade', 'So tief wie möglich, dann über den ganzen Fuß aufstehen']],
  [/Leg_Extensions/, ['Knie liegen auf Höhe der Drehachse', 'Bis zur vollen Streckung heben, kurz halten', 'Langsam absenken']],
  [/Natural_Glute_Ham_Raise|Glute_Ham_Raise/, ['Von den Knien bis zum Kopf eine Linie', 'Langsam nach vorne sinken', 'Mit den Beinbeugern zurückziehen, bei Bedarf mit den Händen helfen']],
  [/Leg_Curl|leg_curl/, ['Hüfte bleibt ruhig', 'Fersen so weit wie möglich zum Gesäß ziehen', 'Langsam zurück, bis die Beine fast gestreckt sind']],
  [/Thigh_Abductor/, ['Aufrecht sitzen, Rücken am Polster', 'Knie nach außen drücken und kurz halten', 'Langsam zurück, das Gewicht nicht absetzen']],
  [/Thigh_Adductor/, ['Aufrecht sitzen, Rücken am Polster', 'Knie zusammendrücken und kurz halten', 'Langsam weit öffnen lassen']],
  [/Calf|calf/, ['Auf den Fußballen stehen, Fersen tief sinken lassen', 'So hoch wie möglich drücken und kurz halten', 'Langsam ablassen, nicht federn']],

  // hips and lower back
  [/kettlebell_swing/, ['Die Kraft kommt aus der Hüfte, nicht aus den Armen', 'Hüfte nach hinten schieben, Rücken bleibt gerade', 'Hüfte schnell strecken, die Kugel schwingt bis Brusthöhe']],
  [/One-Legged_Cable_Kickback/, ['Oberkörper bleibt ruhig, Bauch ist angespannt', 'Bein nach hinten führen, bis das Gesäß fest ist', 'Langsam zurück, kein Hohlkreuz']],
  [/hip_thrust|Hip_Thrust|Glute_Bridge|Lift_Bridge/, ['Füße so stellen, dass die Schienbeine oben senkrecht sind', 'Hüfte strecken und das Gesäß oben fest anspannen', 'Kinn zur Brust, kein Hohlkreuz']],
  [/Pull_Through/, ['Hüfte weit nach hinten schieben, Rücken bleibt gerade', 'Arme bleiben locker und lang', 'Hüfte nach vorne strecken, Gesäß anspannen']],
  [/Good_Morning/, ['Knie leicht gebeugt lassen', 'Hüfte nach hinten schieben, Rücken bleibt gerade', 'Bis zur Dehnung hinten im Oberschenkel, dann aufrichten']],
  [/Romanian_Deadlift|Stiff-Legged|single_leg_rdl/, ['Hüfte nach hinten schieben, Knie nur leicht beugen', 'Gewicht nah an den Beinen führen, Rücken bleibt gerade', 'Bis zur Dehnung hinten im Oberschenkel, dann die Hüfte strecken']],
  [/Deadlift|Rack_Pulls/, ['Gewicht über der Fußmitte, Rücken bleibt gerade', 'Bauch anspannen und die Beine in den Boden drücken', 'Oben aufrecht stehen, nicht nach hinten lehnen']],
  [/Hyperextensions/, ['Das Polster endet knapp unter der Hüfte', 'Langsam nach unten beugen', 'Aufrichten, bis der Körper eine Linie bildet, nicht weiter']],

  // chest
  [/Close-Grip_Barbell_Bench|Floor_Press/, ['Griff etwa schulterbreit', 'Ellenbogen bleiben nah am Körper', 'Kurz ruhig stehen lassen, dann drücken']],
  [/Smith_Machine_Incline|Incline_Dumbbell_Press|Incline_Bench_Press|Incline_Chest_Press/, ['Schulterblätter zusammenziehen, Brust raus', 'Gewicht zur oberen Brust führen', 'Nach oben drücken, Schultern bleiben am Polster']],
  [/Bench_Press_-_With_Bands|Cable_Chest_Press/, ['Stabiler Stand im Schritt, Bauch anspannen', 'Hände von der Brust nach vorne drücken', 'Langsam zurück, bis die Brust gedehnt ist']],
  [/Bench_Press|Chest_Press/, ['Schulterblätter zusammenziehen, Brust raus', 'Gewicht zur Mitte der Brust führen, Ellenbogen schräg zum Körper', 'Nach oben drücken, Gesäß bleibt auf der Bank']],
  [/pike_push_up|Handstand/, ['Hände schulterbreit, Kopf zwischen die Arme', 'Kopf langsam zum Boden senken', 'Nach oben drücken, bis die Arme gestreckt sind']],
  [/Push-?[Uu]p/, ['Körper bleibt von Kopf bis Fuß eine Linie', 'Brust bis knapp über die Hände senken', 'Ellenbogen schräg nach hinten, nicht zur Seite']],
  [/Pushups/, ['Körper bleibt von Kopf bis Fuß eine Linie', 'Brust bis knapp über den Boden senken', 'Ellenbogen schräg nach hinten, nicht zur Seite']],
  [/Bench_Dips|Dip_Machine/, ['Schultern tief halten', 'Ellenbogen zeigen nach hinten', 'Arme ganz strecken, dann langsam zurück']],
  [/Dips_-_Chest/, ['Oberkörper leicht nach vorne lehnen', 'Senken, bis die Oberarme waagrecht sind', 'Schultern tief halten und nach oben drücken']],
  [/Dips_-_Triceps/, ['Oberkörper bleibt aufrecht', 'Ellenbogen nah am Körper, bis die Oberarme waagrecht sind', 'Schultern tief halten und Arme ganz strecken']],
  [/Back_Flyes|Reverse_(Machine_)?Flyes|Rear_Delt|Pull_Apart/, ['Arme fast gestreckt, Schultern tief', 'Arme weit nach außen führen, bis auf Schulterhöhe', 'Langsam zurück, kein Schwung']],
  [/Crossover|Cross_Over|Flye|Butterfly/, ['Ellenbogen leicht gebeugt lassen', 'Arme in einem weiten Bogen vor der Brust zusammenführen', 'Langsam öffnen, bis die Brust gedehnt ist']],

  // back
  [/Pullover/, ['Arme fast gestreckt lassen', 'Gewicht langsam hinter den Kopf senken', 'Bis zur Dehnung, dann über die Brust ziehen']],
  [/Straight-Arm_Pulldown/, ['Arme fast gestreckt, Oberkörper leicht vorgebeugt', 'Stange im Bogen zu den Oberschenkeln ziehen', 'Langsam nach oben, bis der Rücken gedehnt ist']],
  [/Pullups|Chin-Up|Pull_Ups|Pull-Up|pull_up/, ['Aus dem langen Arm starten, Schultern nach unten ziehen', 'Ellenbogen nach unten ziehen, Kinn über die Stange', 'Langsam ablassen, kein Schwung']],
  [/Pulldown|pulldown/, ['Brust raus, nur leicht zurücklehnen', 'Ellenbogen nach unten ziehen, Griff zur oberen Brust', 'Langsam nach oben, bis die Arme lang sind']],
  [/Face_Pull|face_pull/, ['Zug auf Höhe der Augen', 'Hände zu den Ohren, Ellenbogen nach außen', 'Kurz halten, langsam zurück']],
  [/Upright/, ['Gewicht nah am Körper hochziehen', 'Ellenbogen führen, höchstens bis Schulterhöhe', 'Langsam ablassen']],
  [/pendlay_row/, ['Oberkörper fast waagrecht, Rücken bleibt gerade', 'Gewicht vom Boden zügig zum Bauch ziehen', 'Nach jeder Wiederholung am Boden absetzen']],
  [/Inverted_Row/, ['Körper bleibt eine Linie, Fersen am Boden', 'Brust zu den Griffen ziehen', 'Schulterblätter zusammen, langsam ablassen']],
  [/One-Arm_Dumbbell_Row/, ['Mit Hand und Knie auf der Bank abstützen', 'Ellenbogen nah am Körper nach hinten ziehen', 'Hüfte bleibt gerade, langsam ablassen']],
  [/Bent_Over|Bent-Over|T-Bar_Row_with/, ['Hüfte beugen, Rücken bleibt gerade', 'Gewicht zum Bauch ziehen, Ellenbogen nach hinten', 'Oberkörper bleibt ruhig, langsam ablassen']],
  [/Row|row/, ['Brust raus, Oberkörper bleibt ruhig', 'Ellenbogen nach hinten ziehen, Schulterblätter zusammen', 'Langsam nach vorne, bis die Arme lang sind']],

  // shoulders
  [/landmine_press/, ['Stabiler Stand im Schritt, Bauch anspannen', 'Stange von der Schulter schräg nach vorne oben drücken', 'Langsam zurück zur Schulter']],
  [/Push_Press/, ['Kurz in die Knie gehen, Oberkörper bleibt aufrecht', 'Mit den Beinen Schwung holen und über Kopf drücken', 'Arme strecken, dann kontrolliert auf die Schultern']],
  [/Arnold/, ['Start vor den Schultern, Handflächen zu dir', 'Beim Drücken die Hände nach vorne drehen', 'Oben strecken, langsam zurückdrehen']],
  [/Shoulder_Press|Military|Standing_Dumbbell_Press/, ['Bauch und Gesäß anspannen, kein Hohlkreuz', 'Gerade nach oben drücken, bis die Arme gestreckt sind', 'Langsam bis auf Schulterhöhe senken']],
  [/Lateral_Raise|lateral_raise/, ['Ellenbogen leicht gebeugt, Schultern tief', 'Arme seitlich bis auf Schulterhöhe heben', 'Langsam senken, kein Schwung']],
  [/Front_Dumbbell_Raise/, ['Arme fast gestreckt, Bauch anspannen', 'Abwechselnd bis auf Schulterhöhe heben', 'Langsam senken, nicht zurücklehnen']],
  [/External_Rotation/, ['Ellenbogen bleibt im rechten Winkel am Körper', 'Unterarm langsam nach außen drehen', 'Wenig Gewicht, saubere Bewegung']],
  [/Shrug/, ['Arme bleiben lang', 'Schultern gerade nach oben ziehen und kurz halten', 'Langsam senken, nicht kreisen']],

  // arms
  [/Wrist_Curl/, ['Unterarme liegen auf den Oberschenkeln', 'Nur die Handgelenke bewegen sich', 'Langsam und so weit wie möglich']],
  [/Concentration|Preacher|Spider/, ['Oberarm bleibt fest liegen', 'Gewicht nach oben beugen und kurz halten', 'Langsam senken, bis der Arm fast gestreckt ist']],
  [/Incline_Dumbbell_Curl/, ['Rücken am Polster, Oberarme hängen nach unten', 'Beugen, ohne die Ellenbogen nach vorne zu schieben', 'Langsam senken, bis die Arme lang sind']],
  [/Curl|curl/, ['Ellenbogen bleiben am Körper', 'Beugen, ohne mit dem Oberkörper zu schwingen', 'Langsam senken, bis die Arme lang sind']],
  [/Kickback/, ['Oberarm bleibt parallel zum Boden', 'Nur den Unterarm nach hinten strecken', 'Kurz halten, langsam zurück']],
  [/Pushdown|pushdown|Machine_Triceps/, ['Ellenbogen bleiben am Körper', 'Nach unten drücken, bis die Arme gestreckt sind', 'Langsam zurück, Schultern bleiben tief']],
  [/Lying_Dumbbell_Tricep|Skullcrusher/, ['Oberarme bleiben fast senkrecht', 'Gewicht langsam bis knapp hinter den Kopf senken', 'Nur aus den Ellenbogen strecken']],
  [/Overhead_Triceps|overhead_triceps|Standing_Dumbbell_Triceps/, ['Ellenbogen zeigen nach oben und bleiben eng', 'Hinter dem Kopf tief senken', 'Arme strecken, kein Hohlkreuz']],

  // core
  [/Side_Bridge/, ['Ellenbogen unter der Schulter', 'Hüfte hoch, der Körper bildet eine Linie', 'Ruhig weiteratmen und halten']],
  [/Plank/, ['Ellenbogen unter den Schultern', 'Bauch und Gesäß anspannen, die Hüfte hängt nicht durch', 'Ruhig weiteratmen und halten']],
  [/Ab_Roller/, ['Gesäß und Bauch fest anspannen', 'Nur so weit rollen, wie der Rücken gerade bleibt', 'Mit dem Bauch zurückziehen']],
  [/Hanging_Leg_Raise/, ['Ruhig hängen, nicht schwingen', 'Beine heben und das Becken mit einrollen', 'Langsam senken']],
  [/Dead_Bug/, ['Unterer Rücken bleibt fest am Boden', 'Gegenüberliegenden Arm und Bein strecken', 'Langsam wechseln und ausatmen']],
  [/Reverse_Crunch/, ['Knie zur Brust ziehen, das Becken rollt vom Boden', 'Ohne Schwung arbeiten', 'Langsam ablegen']],
  [/Crunch/, ['Rippen in Richtung Becken einrollen', 'Hüfte bleibt ruhig, nicht mit den Armen ziehen', 'Unten ausatmen, langsam zurück']],
  [/Russian_Twist/, ['Leicht zurücklehnen, Brust raus', 'Den Oberkörper drehen, nicht nur die Arme', 'Langsam von Seite zu Seite']],
  [/Pallof/, ['Seitlich zum Kabel stehen, Bauch anspannen', 'Hände gerade vor die Brust drücken', 'Nicht zum Kabel drehen lassen, kurz halten']],
]

/** Three short hints for a library exercise; none for own exercises. */
export function cuesFor(id: string): readonly string[] {
  const key = id.replace(/^\w+:/, '')
  return RULES.find(([rule]) => rule.test(key))?.[1] ?? []
}

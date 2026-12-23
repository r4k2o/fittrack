import{d as e,m as t,p as n,u as r}from"./format-Ujnxst37.js";import{r as i}from"./foodSearch-BOl2KKrC.js";var a={kcal:0,protein:0,carbs:0,fat:0},o=[`fibre`,`sugar`,`satFat`,`salt`];function s(e,t){let n=t/100,r={kcal:e.kcal*n,protein:e.protein*n,carbs:e.carbs*n,fat:e.fat*n};for(let t of o){let i=e[t];i!=null&&(r[t]=i*n)}return r}function c(e,t){let n={kcal:e.kcal+t.kcal,protein:e.protein+t.protein,carbs:e.carbs+t.carbs,fat:e.fat+t.fat};for(let r of o)(e[r]!=null||t[r]!=null)&&(n[r]=(e[r]??0)+(t[r]??0));return n}function l(e){return e.reduce(c,a)}function u(e){let t=e=>Math.round(e*10)/10,n={kcal:Math.round(e.kcal),protein:t(e.protein),carbs:t(e.carbs),fat:t(e.fat)};for(let r of o){let i=e[r];i!=null&&(n[r]=r===`salt`?Math.round(i*100)/100:t(i))}return n}function d(e){return 4*e.protein+4*e.carbs+9*e.fat}function f(e){let t=d(e),n=e.kcal-t,r=Math.max(e.kcal,t,1);return{ok:Math.abs(n)<=15||Math.abs(n)/r<=.2,computedKcal:t,diffKcal:n}}var p=`
# Obst
Apfel|52|0.3|13.8|0.2|2.4|10.4|0|1 Stück=180;1 kleiner=120|Äpfel
Birne|57|0.4|15.2|0.1|3.1|9.8|0|1 Stück=170|Birnen
Banane|90|1.1|20|0.2|2.6|17|0.1|1 Stück=120;1 große=150|Bananen
Orange|47|0.9|9.4|0.2|2.2|9.4|0|1 Stück=180|Orangen
Mandarine|46|0.7|10.1|0.3|1.9|9.5|0|1 Stück=70|Clementine,Mandarinen
Zitrone|29|1.1|3.2|0.3|2.8|2.5|0|1 Stück=80|Zitronen
Grapefruit|42|0.8|9|0.1|1.6|8.5|0|1 Hälfte=150|Pampelmuse
Erdbeeren|32|0.7|5.5|0.3|2|4.9|0|1 Handvoll=100|Erdbeere
Himbeeren|43|1.3|5|0.5|4.7|4.4|0|1 Handvoll=100|Himbeere
Heidelbeeren|42|0.6|9.1|0.4|4.9|9|0|1 Handvoll=100|Blaubeeren,Heidelbeere
Brombeeren|43|1.4|4.9|0.5|5.3|4.9|0|1 Handvoll=100|Brombeere
Weintrauben|70|0.7|16|0.2|1.5|16|0|1 Handvoll=100|Trauben
Kirschen|63|1.1|13.3|0.3|1.6|12.5|0|1 Handvoll=100|Kirsche
Pflaumen|46|0.7|10|0.3|1.4|9.9|0|1 Stück=40|Zwetschgen,Zwetschken
Pfirsich|41|0.9|8.9|0.1|1.5|8.4|0|1 Stück=150|Pfirsiche
Nektarine|44|1.1|9|0.3|1.7|8|0|1 Stück=140|Nektarinen
Marille|43|0.9|8.5|0.1|1.6|8.5|0|1 Stück=45|Aprikose,Marillen,Aprikosen
Kiwi|61|1.1|12|0.5|1.9|9|0|1 Stück=75|Kiwis
Ananas|55|0.5|12|0.1|1.4|11.5|0|1 Scheibe=80|
Mango|62|0.6|13.5|0.4|1.8|12.5|0.1|1 Stück=250|Mangos
Wassermelone|30|0.6|7.5|0.2|0.4|6|0|1 Scheibe=300|Melone
Honigmelone|36|0.5|8|0.1|0.8|8|0|1 Spalte=250|Melone
Avocado|160|2|1.8|14.7|6.7|0.7|2.1|1 Stück=150;1 Hälfte=70|Avocados
Granatapfel|83|1.7|19|1.2|4|14|0.1|1 Stück=200|
Feige|74|0.8|16|0.3|2.9|16|0|1 Stück=50|Feigen frisch
Datteln|282|2.5|65|0.4|8|64|0|1 Stück=8|Dattel,Trockendatteln
Rosinen|299|3.1|66|0.5|3.7|59|0.1|1 EL=15;1 Handvoll=30|Sultaninen
Getrocknete Aprikosen|241|3.4|55|0.5|7.3|53|0|1 Stück=8|Trockenaprikosen,Dörrmarillen
Getrocknete Feigen|249|3.3|57|1|9.8|48|0.2|1 Stück=20|Trockenfeigen
Getrocknete Cranberries|308|0.1|82|1.4|5.3|72|0.1|1 Handvoll=30|Cranberries
Apfelmus|45|0.3|11|0.1|1.2|10|0|1 EL=20;1 Portion=100|Apfelmus ungesüßt
Bananenchips|520|2.3|58|34|7|35|29|1 Handvoll=30|
Papaya|43|0.5|9.8|0.3|1.7|7.8|0.1|1 Stück=300|
Litschi|66|0.8|16.5|0.4|1.3|15|0.1|1 Stück=10|Lychee
Johannisbeeren|44|1.2|8.5|0.2|3.5|7|0|1 Handvoll=100|Ribisel
Kaki|70|0.6|16|0.2|3.6|12.5|0|1 Stück=150|Sharon
# Gemüse
Karotte|36|0.9|7.3|0.2|2.8|6.6|0|1 Stück=80|Möhre,Karotten,Möhren,Gelbe Rübe
Gurke|12|0.6|1.8|0.2|0.5|1.7|0|1 Stück=300|Salatgurke
Tomate|18|0.9|2.6|0.2|1.2|2.6|0|1 Stück=100|Paradeiser,Tomaten
Kirschtomaten|18|0.9|2.7|0.2|1.2|2.6|0|1 Stück=15|Cherrytomaten,Cocktailtomaten
Paprika rot|37|1|6.4|0.3|3.6|5.3|0|1 Stück=160|Paprikaschote,Paprika
Paprika grün|20|0.9|2.9|0.2|1.9|2.4|0|1 Stück=150|Paprika
Zwiebel|36|1.2|7|0.2|1.7|4.2|0|1 Stück=80|Zwiebeln
Knoblauch|141|6.1|28.4|0.1|2.1|1|0|1 Zehe=4|
Lauch|29|2.1|3.3|0.3|2.3|3|0|1 Stange=150|Porree
Frühlingszwiebel|28|1.8|4.4|0.2|2.6|2.3|0|1 Stück=15|Jungzwiebel,Lauchzwiebel
Brokkoli|34|2.8|4|0.4|2.6|1.7|0.1|1 Röschen=25|Broccoli
Blumenkohl|25|1.9|2.5|0.3|2.9|1.9|0|1 Röschen=30|Karfiol
Zucchini|19|1.6|2.2|0.4|1.1|2|0.1|1 Stück=200|
Aubergine|24|1|2.5|0.2|3.4|2.4|0|1 Stück=250|Melanzani
Spinat|23|2.9|1.4|0.4|2.2|0.4|0.1|1 Portion=100|Blattspinat
Eisbergsalat|14|0.9|1.8|0.1|1.2|1.8|0|1 Portion=80|
Kopfsalat|14|1.4|1.4|0.2|1.5|0.9|0|1 Portion=80|Salat,Grüner Salat
Rucola|25|2.6|2.1|0.7|1.6|2.1|0.2|1 Handvoll=20|Rauke
Feldsalat|21|1.8|0.7|0.4|1.5|0.5|0.1|1 Handvoll=25|Vogerlsalat
Weißkohl|25|1.3|3.5|0.2|2.5|3.2|0|1 Portion=100|Kraut,Weißkraut
Rotkohl|27|1.5|3.5|0.2|2.5|3.5|0|1 Portion=100|Rotkraut
Wirsing|33|3.1|3|0.4|3.2|3|0.1|1 Portion=100|
Rosenkohl|43|4.5|3.3|0.3|4.4|2.2|0.1|1 Portion=100|Kohlsprossen
Kohlrabi|24|1.7|3.7|0.1|1.4|2.8|0|1 Stück=200|
Spargel|20|2.2|2|0.1|1.5|1.9|0|1 Portion=250|Spargel grün,Spargel weiß
Champignons|22|2.7|0.5|0.3|2|0.5|0|1 Portion=100|Pilze,Schwammerl,Champignon
Süßkartoffel|86|1.6|20|0.1|3|4.2|0|1 Stück=200|Süßkartoffeln
Kartoffeln|70|2|14.8|0.1|2|0.8|0|1 Stück=100|Erdäpfel,Kartoffel
Kartoffeln gekocht|77|2|16.8|0.1|1.7|0.9|0|1 Stück=90|Pellkartoffeln,Salzkartoffeln,Erdäpfel gekocht
Kürbis|28|1.1|4.4|0.3|2.2|3.3|0.1|1 Portion=150|Hokkaido,Butternuss
Rote Bete|43|1.6|9.6|0.2|2.8|6.8|0|1 Stück=100|Rote Rübe,Rote Beete
Radieschen|15|1.1|2.1|0.1|1.6|1.9|0|1 Stück=10|
Knollensellerie|25|1.6|2.3|0.3|4.2|2.2|0.1|1 Portion=100|Sellerie
Fenchel|28|1.2|4.2|0.2|3.1|3|0|1 Knolle=250|
Mais (Dose)|80|2.5|14|1.2|2.5|3|0.2|1 EL=20;1 Dose=140|Dosenmais,Zuckermais
Erbsen (TK)|70|5.6|9.5|0.5|5.5|4.5|0.1|1 Portion=100|Erbsen,Tiefkühlerbsen
Grüne Bohnen|25|2.4|3.3|0.2|2.3|1.5|0|1 Portion=150|Fisolen,Bohnen grün
Sauerkraut|19|1.4|2|0.3|2.5|1.5|0|1 Portion=150|
Oliven|145|1|3.8|15|3.3|0|2|1 Stück=4|Oliven grün,Oliven schwarz
Tomatenmark|82|4.5|14|0.5|4|12|0.1|1 EL=15|Paradeismark
Gehackte Tomaten (Dose)|22|1.2|3.7|0.2|1.2|3.5|0|1 Dose=400|Dosentomaten,Tomaten gehackt,Pizzatomaten
Passierte Tomaten|25|1.3|4|0.2|1.3|3.8|0|1 Packung=500|Passata
Gemischter Salat|15|1.2|1.8|0.2|1.4|1.6|0|1 Portion=100|Blattsalat
Mangold|19|1.8|2.1|0.2|1.6|1.1|0|1 Portion=100|
Chinakohl|13|1.2|1.2|0.2|1.2|1.2|0|1 Portion=100|
Pak Choi|13|1.5|1.2|0.2|1|0.8|0|1 Portion=100|
Rhabarber|21|0.9|1.4|0.1|3.2|1.1|0|1 Stange=60|
Petersilie|36|3|3.7|0.8|3.3|0.9|0.1|1 EL=3|
Basilikum (frisch)|23|3.2|1|0.6|1.6|0.3|0|1 Handvoll=10|
Ingwer|80|1.8|18|0.8|2|1.7|0.2|1 Stück=10|
Pastinake|75|1.2|15|0.3|4.9|4.8|0.1|1 Stück=120|
Zuckerschoten|42|2.8|5|0.2|2.6|4|0|1 Portion=100|
Gewürzgurken|15|0.6|2.4|0.2|1|2|0|1 Stück=40|Essiggurken,Salzgurken
Peperoni (eingelegt)|20|1|3|0.3|2|2|0|1 Stück=15|Pfefferoni
# Brot und Backwaren
Haferflocken|372|13.5|58.7|7|10|1.2|1.3|1 EL=10;1 Portion=50|Porridge,Haferflocken zart,Haferflocken kernig
Müsli (ohne Zucker)|352|10|63|6|8|12|1|1 Portion=50|Basismüsli,Müsli
Knuspermüsli|430|9|62|15|7|20|3|1 Portion=50|Granola,Crunchy
Cornflakes|378|7.5|84|0.9|3|8|0.2|1 Portion=30|
Weißbrot|250|8.5|50|1.5|3|3|0.3|1 Scheibe=40|Brot weiß
Toastbrot|260|8|49|3.5|3|4|0.8|1 Scheibe=25|Buttertoast,Sandwichbrot,Toast
Vollkorntoast|250|9|43|3.5|6|4|0.7|1 Scheibe=28|Toast Vollkorn
Vollkornbrot|215|7.5|38|1.5|7|3|0.3|1 Scheibe=50|Brot Vollkorn
Roggenbrot|210|6.5|42|1.1|6.5|2.5|0.2|1 Scheibe=50|Brot Roggen
Mischbrot|230|7|46|1.3|4.5|3|0.2|1 Scheibe=50|Roggenmischbrot,Brot
Semmel|275|9|55|1.5|3|3|0.3|1 Stück=50|Brötchen,Kaisersemmel,Weckerl,Schrippe
Vollkornsemmel|245|9.5|42|2.5|7|3|0.4|1 Stück=60|Vollkornbrötchen
Laugenbrezel|280|9|55|2.5|3|2|0.5|1 Stück=100|Breze,Brezel,Laugenstange
Croissant|406|8|45|21|2.5|8|12|1 Stück=60|Kipferl,Butterkipferl
Knäckebrot|340|10|66|1.5|14|2|0.3|1 Scheibe=10|Knäcke
Reiswaffeln|380|8|80|3|2|0.5|0.6|1 Stück=8|Reiswaffel,Reiscracker
Zwieback|400|10|72|7|4|10|2|1 Stück=8|
Bagel|250|10|49|1.5|2.2|5|0.3|1 Stück=90|
Wrap (Weizentortilla)|300|8|50|7|3|2|2|1 Stück=60|Tortilla,Wrap
Fladenbrot|270|9|52|2.5|3|2|0.5|1 Stück=100|Pita,Pitabrot
Baguette|260|9|54|1.2|3|3|0.3|1 Scheibe=30|
Weizenmehl|349|10|72|1|3|0.3|0.2|1 EL=10|Mehl,Mehl Type 405,Weizenmehl 480
Vollkornmehl|330|11.5|60|2|10|1|0.3|1 EL=10|Weizenvollkornmehl
Semmelbrösel|360|12|70|2|4|3|0.5|1 EL=10|Paniermehl,Brösel
Gnocchi|160|3.5|34|0.5|2|1|0.1|1 Portion=200|Kartoffelgnocchi
Pumpernickel|190|5.5|36|1.2|9|4|0.2|1 Scheibe=40|
Mehrkornbrot|240|8|41|3.5|7|3|0.5|1 Scheibe=50|Körnerbrot
Kornspitz|280|10|45|5|5|3|0.8|1 Stück=60|
Haferkleie|330|17|45|7|15|1|1.3|1 EL=10|
# Nudeln, Reis und Getreide
Spaghetti (trocken)|356|12.5|71|1.5|3|3|0.3|1 Portion=80|Nudeln trocken,Pasta,Spaghetti roh
Spaghetti (gekocht)|158|5.8|30.9|0.9|1.8|0.6|0.2|1 Portion=250|Nudeln gekocht,Pasta gekocht
Vollkornnudeln (trocken)|340|13|62|2.5|9|3|0.4|1 Portion=80|Vollkornpasta
Vollkornnudeln (gekocht)|150|6|28|1.1|4|0.8|0.2|1 Portion=250|Vollkornpasta gekocht
Reis (trocken)|350|7|77|0.6|1.4|0.3|0.2|1 Portion=75|Reis roh,Basmatireis,Jasminreis,Langkornreis
Reis (gekocht)|125|2.7|28|0.3|0.4|0.1|0.1|1 Portion=200|Reis gekocht
Vollkornreis (trocken)|350|7.5|72|2.5|3.5|0.7|0.5|1 Portion=75|Naturreis,Brauner Reis
Vollkornreis (gekocht)|123|2.7|25.6|1|1.8|0.2|0.2|1 Portion=200|Naturreis gekocht
Couscous (trocken)|360|12|73|1.5|4|1|0.2|1 Portion=70|
Couscous (gekocht)|112|3.8|23|0.2|1.4|0.1|0|1 Portion=200|
Quinoa (trocken)|368|14|64|6|7|2|0.7|1 Portion=70|
Quinoa (gekocht)|120|4.4|21.3|1.9|2.8|0.9|0.2|1 Portion=180|
Bulgur (trocken)|342|12|63|1.3|12|0.4|0.2|1 Portion=70|
Bulgur (gekocht)|83|3|18.6|0.2|4.5|0.1|0|1 Portion=200|
Polenta (Maisgrieß)|350|8|75|1|3|1|0.2|1 Portion=70|Maisgrieß
Hirse|360|11|69|4|4|1|0.7|1 Portion=70|
Grieß|350|11|72|1|4|1|0.2|1 EL=15|Weizengrieß
Milchreis|125|3.3|20|3.5|0.3|8|2.2|1 Portion=250|
Semmelknödel|170|6|27|4|2|2|1.3|1 Stück=80|Knödel
Kartoffelknödel|130|3|27|1|2|1|0.3|1 Stück=100|
Spätzle (gekocht)|160|6|28|2.5|1.5|1|0.7|1 Portion=250|Eierspätzle,Knöpfle
Reisnudeln (trocken)|360|6|80|0.6|1.5|0.2|0.2|1 Portion=70|Glasnudeln,Reisnudeln
Risotto|130|3|22|3|0.5|0.5|1.5|1 Portion=300|
Kartoffelsalat|140|2|16|8|1.5|1.5|1|1 Portion=200|Erdäpfelsalat
# Milch und Milchprodukte
Vollmilch (3,5 %)|65|3.4|4.8|3.6|0|4.8|2.4|1 Glas=200;1 Schuss=30|Milch,H-Milch,Frischmilch
Milch (1,5 %)|47|3.4|4.9|1.5|0|4.9|1|1 Glas=200;1 Schuss=30|fettarme Milch,Milch
Milch (0,5 %)|35|3.4|4.9|0.5|0|4.9|0.3|1 Glas=200|Magermilch,Milch
Laktosefreie Milch (1,5 %)|47|3.4|4.9|1.5|0|4.9|1|1 Glas=200|Milch laktosefrei
Haferdrink|45|0.5|8|1.5|0.8|4|0.2|1 Glas=200|Hafermilch,Haferdrink
Sojadrink|40|3.3|2.5|1.8|0.5|2.4|0.3|1 Glas=200|Sojamilch
Mandeldrink|24|0.5|3|1.1|0.3|2.5|0.1|1 Glas=200|Mandelmilch
Reisdrink|47|0.1|9.5|1|0.1|4|0.1|1 Glas=200|Reismilch
Joghurt (3,5 %)|66|3.5|4.7|3.5|0|4.7|2.3|1 Becher=150|Naturjoghurt,Joghurt natur
Joghurt (1,5 %)|47|3.5|4.8|1.5|0|4.8|1|1 Becher=150|Naturjoghurt fettarm
Griechischer Joghurt (10 %)|130|5|4|10|0|4|6.5|1 Becher=150|Joghurt griechisch,Greek Yogurt
Griechischer Joghurt (0 %)|55|10|3.5|0.2|0|3.5|0.1|1 Becher=150|Magerjoghurt griechisch
Fruchtjoghurt|90|3.2|15|2|0.2|13|1.3|1 Becher=150|Joghurt Frucht
Skyr|63|11|4|0.2|0|4|0.1|1 Becher=150|Skyr natur
Magerquark|67|12.5|3.8|0.3|0|3.8|0.2|1 EL=25;1 Becher=250|Topfen mager,Quark,Magertopfen
Speisequark (20 %)|120|10|3.5|8|0|3.5|5|1 EL=25|Topfen 20 %,Quark 20 %,Speisetopfen
Hüttenkäse|98|12.5|3|4.3|0|3|2.7|1 Becher=200|Körniger Frischkäse,Cottage Cheese
Frischkäse natur|250|6|3.5|23|0|3.5|15|1 EL=20;1 Portion=30|Philadelphia,Frischkäse
Frischkäse light|130|9|5|8|0|4|5|1 EL=20|Frischkäse fettarm
Mozzarella|245|18|1|19|0|1|12|1 Kugel=125|
Gouda|356|25|0.1|28|0|0.1|18|1 Scheibe=25|Käse,Schnittkäse
Emmentaler|380|28|0.1|30|0|0.1|19|1 Scheibe=25|Käse
Edamer|300|26|0.1|21|0|0.1|14|1 Scheibe=25|Käse
Camembert|300|20|0.5|24|0|0.5|16|1 Stück=125|
Parmesan|392|36|0|26|0|0|17|1 EL=5;1 Stück=20|Grana Padano,Parmigiano
Feta|264|14|1.4|21|0|1.4|14|1 Portion=50|Schafkäse,Hirtenkäse
Halloumi|320|21|2|25|0|1|16|1 Scheibe=40|Grillkäse
Bergkäse|390|28|0|31|0|0|20|1 Scheibe=25|Käse
Butter|741|0.7|0.6|82|0|0.6|52|1 TL=5;1 EL=12;1 Portion=10|
Margarine|720|0.2|0.5|80|0|0.5|23|1 TL=5;1 Portion=10|
Schlagobers (30 %)|292|2.4|3.2|30|0|3.2|20|1 EL=15|Sahne,Schlagsahne,Obers
Kaffeesahne (10 %)|120|3|4|10|0|4|6.5|1 Portion=10|Kaffeeobers
Sauerrahm (15 %)|160|3|4|15|0|4|10|1 EL=20|Saure Sahne,Sauerrahm,Schmand
Crème fraîche|292|2.4|3.2|30|0|3|20|1 EL=20|
Ei|143|12.6|0.7|9.9|0|0.7|3.1|1 Stück=60;1 Stück M=55|Eier,Hühnerei
Ei (gekocht)|143|12.6|0.7|9.9|0|0.7|3.1|1 Stück=55|Eier gekocht,Hartgekochtes Ei
Eiklar|48|10.5|0.7|0.2|0|0.7|0|1 Stück=33|Eiweiß,Eiklar
Eigelb|352|16|0.3|31|0|0.3|10|1 Stück=18|Dotter
Kefir (3,5 %)|64|3.4|4|3.5|0|4|2.3|1 Glas=200|
Buttermilch|37|3.4|4|0.5|0|4|0.3|1 Glas=200|
Mascarpone|410|4.5|4|42|0|4|28|1 EL=25|
Ricotta|160|11|3|12|0|3|7.5|1 EL=25|
Schmelzkäse|265|13|5|21|0|4|13|1 Scheibe=20|Streichkäse
Reibekäse|340|25|1|26|0|1|17|1 EL=8;1 Handvoll=30|Pizzakäse,Käse gerieben
Vanillepudding|105|3.2|17|2.8|0|12|1.8|1 Becher=125|Pudding
Spiegelei|196|13.6|0.8|15|0|0.8|4.5|1 Stück=60|
Rührei|170|11|1.5|13|0|1.5|4|1 Portion=120|
Omelett|154|11|1|12|0|1|3.5|1 Stück=150|Omelette
# Fleisch und Wurst
Hühnerbrust (roh)|110|23|0|1.5|0|0|0.4|1 Stück=150|Hähnchenbrust,Hühnerbrustfilet,Hendlbrust
Hühnerbrust (gebraten)|165|31|0|3.6|0|0|1|1 Stück=120|Hähnchenbrust gebraten,Hendlbrust gebraten
Hühnerkeule (mit Haut)|185|18|0|12|0|0|3.4|1 Stück=150|Hähnchenschenkel,Hendlkeule
Putenbrust|105|24|0|1|0|0|0.3|1 Stück=150|Putenschnitzel,Truthahnbrust
Rinderhackfleisch (mager)|160|20|0|9|0|0|3.7|1 Portion=125|Faschiertes,Hackfleisch Rind
Hackfleisch gemischt|250|17|0|20|0|0|7.6|1 Portion=125|Faschiertes,Gemischtes Hackfleisch
Rindfleisch (mager)|121|21|0|4|0|0|1.7|1 Portion=150|Rindersteak,Rindsgulasch,Rindfleisch
Schweineschnitzel|110|22|0|2.5|0|0|0.9|1 Stück=150|Schnitzel roh,Schweinsschnitzel
Schweinefilet|108|22|0|2|0|0|0.7|1 Stück=150|Schweinslungenbraten
Schweinenacken|190|18|0|13|0|0|4.7|1 Scheibe=150|Schopf,Karree
Speck (durchwachsen)|520|10|0|52|0|0|19|1 Scheibe=15|Bauchspeck,Frühstücksspeck
Bacon (gebraten)|541|37|1.4|42|0|0|14|1 Scheibe=8|Frühstücksspeck gebraten
Kochschinken|107|19|0.6|3.2|0|0.5|1.1|1 Scheibe=20|Schinken,Beinschinken
Rohschinken|220|28|0.1|12|0|0.1|4.4|1 Scheibe=15|Serrano,Prosciutto,Parmaschinken
Salami|450|22|1|40|0|0.5|15|1 Scheibe=8|
Leberkäse|285|12|1|26|0|0.5|10|1 Scheibe=80|Fleischkäse
Leberwurst|300|12|1|28|0|0.5|10|1 EL=15;1 Scheibe=20|
Extrawurst|260|11|2|23|0|1|8.5|1 Scheibe=20|Lyoner
Geflügelaufschnitt|110|16|2|4|0|1|1.2|1 Scheibe=15|Putenaufschnitt,Hühneraufschnitt
Wiener Würstchen|270|12|1.5|25|0|0.5|9|1 Stück=50|Wiener,Würstel,Frankfurter
Bratwurst|300|13|1|27|0|0.5|10|1 Stück=120|Bratwürstel
Käsekrainer|300|13|1.5|27|0|0.5|11|1 Stück=150|Käsewurst
Kalbsschnitzel|100|21|0|1.5|0|0|0.6|1 Stück=150|Kalbfleisch
Frikadelle|230|15|8|15|0.5|1|5|1 Stück=100|Laibchen,Faschiertes Laibchen,Fleischpflanzerl,Bulette
Geflügelleber|120|19|0.7|4.8|0|0.2|1.6|1 Portion=100|Hühnerleber
# Fisch
Lachs (roh)|200|20|0|13|0|0|3|1 Filet=150|Lachsfilet
Räucherlachs|170|22|0|9|0|0|2|1 Scheibe=25|Lachs geräuchert
Thunfisch (Dose, naturell)|112|25|0|1|0|0|0.3|1 Dose=130|Thunfisch im eigenen Saft
Thunfisch (Dose, in Öl)|200|25|0|11|0|0|2|1 Dose=130|Thunfisch in Öl
Forelle|120|19|0|4.5|0|0|1.1|1 Stück=200|
Kabeljau|82|18|0|0.7|0|0|0.1|1 Filet=150|Dorsch
Seelachs|90|19|0|1|0|0|0.2|1 Filet=150|Köhler
Garnelen|90|18|0.5|1.2|0|0|0.3|1 Portion=100|Shrimps,Crevetten
Makrele|200|19|0|14|0|0|3.3|1 Filet=150|
Sardinen (Dose, in Öl)|210|25|0|12|0|0|3|1 Dose=90|Sardinen
Pangasius|90|14|0|3.5|0|0|1|1 Filet=150|
Fischstäbchen|190|13|16|8|1|1|1|1 Stück=28|Fischstäbchen paniert
# Hülsenfrüchte, Nüsse und Samen
Linsen (trocken)|340|24|50|1.5|11|2|0.2|1 Portion=70|Rote Linsen,Linsen roh,Tellerlinsen
Linsen (gekocht)|116|9|20|0.4|8|1.8|0.1|1 Portion=200|Linsen gekocht
Kichererbsen (trocken)|378|20|63|6|12|11|0.6|1 Portion=70|Kichererbsen roh
Kichererbsen (Dose)|120|7|16|2.5|5|2|0.3|1 Dose=240;1 Portion=150|Kichererbsen gekocht
Kidneybohnen (Dose)|100|7|13|0.5|6|1|0.1|1 Dose=250|Bohnen rot
Weiße Bohnen (Dose)|90|6|13|0.4|5|1|0.1|1 Dose=250|Bohnen weiß
Schwarze Bohnen (Dose)|91|6|14|0.4|6|0.5|0.1|1 Dose=250|
Edamame|122|11|9|5|5|2|0.6|1 Portion=100|Sojabohnen
Tofu natur|125|13|1.5|7|1|0.5|1|1 Packung=200;1 Scheibe=50|Tofu
Räuchertofu|190|18|2|12|1|1|1.8|1 Packung=200|Tofu geräuchert
Tempeh|190|19|9|11|5|0|2.2|1 Portion=100|
Seitan|130|24|4|2|1|0|0.3|1 Portion=100|
Sojaschnetzel (trocken)|330|52|17|1|13|8|0.2|1 Portion=40|Sojagranulat
Erdnussbutter|590|25|10|50|6|6|10|1 EL=16;1 TL=8|Erdnussmus,Peanutbutter
Erdnüsse|590|25|8|49|8|4|8|1 Handvoll=30|Erdnüsse geröstet
Mandeln|580|21|7|51|12|4|4|1 Handvoll=30;1 Stück=1.2|Mandelkerne
Walnüsse|690|15|7|65|7|3|6|1 Handvoll=30;1 Stück=4|Walnusskerne
Haselnüsse|640|14|10|61|10|4|4.5|1 Handvoll=30|Haselnusskerne
Cashewkerne|570|18|30|44|3|6|8|1 Handvoll=30|Cashews
Pistazien|580|20|17|45|10|8|5.5|1 Handvoll=30|
Kürbiskerne|560|30|5|46|6|1|8.5|1 EL=10;1 Handvoll=30|
Sonnenblumenkerne|584|21|20|51|8.6|3|5.2|1 EL=10|
Leinsamen|534|18|29|42|27|1.5|3.7|1 EL=10|Leinsamen geschrotet,Flohsamen
Chiasamen|490|17|42|31|34|0|3.3|1 EL=12|Chia
Sesam|570|18|11|50|12|0.3|7|1 EL=10|Sesamsamen
Mandelmus|600|21|10|54|10|4|4|1 EL=16|Mandelbutter
Tahin|595|17|18|54|9|0.5|7.5|1 EL=15|Sesammus,Tahini
Kokosraspel|604|6.5|7|62|16|7|53|1 EL=8|Kokosflocken
Nuss-Nougat-Creme|540|6|58|31|3|55|11|1 TL=15;1 EL=20|Nutella,Nussnougatcreme,Haselnussaufstrich
Studentenfutter|520|14|33|37|6|28|6|1 Handvoll=30|Nussmischung,Trail Mix
Trockenpflaumen|242|2.2|57|0.4|7|38|0|1 Stück=8|Dörrpflaumen,Backpflaumen
# Öle, Soßen und Aufstriche
Olivenöl|900|0|0|100|0|0|14|1 EL=10;1 TL=5|Öl
Rapsöl|900|0|0|100|0|0|7|1 EL=10;1 TL=5|Öl,Pflanzenöl
Sonnenblumenöl|900|0|0|100|0|0|11|1 EL=10;1 TL=5|Öl,Pflanzenöl
Kokosöl|900|0|0|100|0|0|87|1 EL=10;1 TL=5|Kokosfett
Mayonnaise|740|1|2|80|0|1.5|10|1 EL=15|Majo
Ketchup|100|1.2|23|0.2|0.5|22|0|1 EL=15|
Senf|70|5|4|4|2|2|0.3|1 TL=5|Mostrich
Sojasoße|60|7|5|0.1|0.5|0.5|0|1 EL=15|Sojasauce
Pesto|450|5|5|45|2|3|6|1 EL=15|Basilikumpesto,Pesto Genovese
Tomatensauce (Fertig)|60|1.5|9|2|1.5|7|0.3|1 Portion=125|Tomatensoße,Pastasauce
Hummus|230|7|12|17|5|0.5|2|1 EL=25|
Guacamole|150|2|6|14|4|1|2.5|1 EL=25|
Honig|304|0.4|75|0|0.2|75|0|1 TL=10;1 EL=20|
Marmelade|250|0.5|60|0.1|0.7|58|0|1 TL=12;1 EL=20|Konfitüre,Jam
Zucker|400|0|100|0|0|100|0|1 TL=4;1 EL=12|Haushaltszucker,Kristallzucker
Ahornsirup|260|0|67|0|0|60|0|1 EL=20|
Kakaopulver|350|22|11|21|28|1|12|1 EL=8;1 TL=3|Kakao
Agavendicksaft|310|0|76|0|0|68|0|1 EL=20|Agavensirup
Kokosmilch|170|1.5|3|17|0|2|15|1 Dose=400;1 EL=15|Kokosmilch Dose
# Süßes und Snacks
Vollmilchschokolade|535|7.5|57|31|2|56|19|1 Rippe=5;1 Tafel=100|Milchschokolade,Schokolade
Zartbitterschokolade|540|6|47|35|10|35|21|1 Rippe=5;1 Tafel=100|Bitterschokolade,Schokolade
Edelbitterschokolade (70 %)|580|9|25|45|11|20|27|1 Rippe=5|Schokolade 70 %,Schokolade dunkel
Weiße Schokolade|540|6|58|32|0|58|20|1 Rippe=5|
Gummibärchen|343|7|77|0.5|0|46|0.1|1 Handvoll=30|Fruchtgummi,Gummibären
Kartoffelchips|540|6|50|34|4|1|3|1 Handvoll=30|Chips
Salzstangen|380|10|74|3|3|2|0.6|1 Stück=3|Salzstangerl,Salzgebäck
Butterkekse|450|7.5|74|13|2|20|7|1 Stück=5|Kekse
Müsliriegel|390|6|65|12|5|30|3|1 Stück=25|
Proteinriegel|370|33|33|11|5|8|5|1 Stück=50|Eiweißriegel
Vanilleeis|200|3.5|24|10|0|22|6|1 Kugel=50|Eis,Eiscreme
Popcorn|387|13|78|4.5|14|1|0.6|1 Portion=30|
Whey-Protein (Pulver)|390|78|6|6|0|4|3|1 Messlöffel=30|Proteinpulver,Eiweißpulver,Proteinshake
Apfelstrudel|215|3|33|8|2|15|3|1 Stück=150|Strudel
Kaiserschmarrn|230|6|30|10|1|14|4|1 Portion=250|Schmarrn
Palatschinke|190|6|23|8|1|6|3|1 Stück=80|Pfannkuchen,Palatschinken,Crêpe
Sachertorte|400|5|50|21|2|35|10|1 Stück=100|Torte,Kuchen
Marmorkuchen|400|5.5|50|20|1|28|10|1 Stück=70|Kuchen,Gugelhupf
# Getränke
Kaffee (schwarz)|1|0.1|0|0|0|0|0|1 Tasse=200|Kaffee,Espresso
Tee (ungesüßt)|0|0|0|0|0|0|0|1 Tasse=250|Tee,Früchtetee
Cola|42|0|10.6|0|0|10.6|0|1 Glas=250;1 Dose=330|Coca-Cola,Pepsi
Cola Zero|0|0|0|0|0|0|0|1 Dose=330|Cola light,Zero
Orangensaft|45|0.7|10|0.2|0.2|9|0|1 Glas=200|Saft
Apfelsaft|46|0.1|11|0.1|0.2|10|0|1 Glas=200|Saft
Apfelschorle|22|0|5.3|0|0|5|0|1 Glas=250|Gespritzter
Smoothie (Frucht)|55|0.5|12|0.2|1|11|0|1 Flasche=250|
Energydrink|45|0|11|0|0|11|0|1 Dose=250|Red Bull
Bier|43|0.4|3.3|0|0|0|0|1 Glas=500;1 Flasche=330|Pils,Helles,Lager
Weißwein|73|0.1|2.5|0|0|1|0|1 Glas=125|Wein
Rotwein|75|0.1|2.7|0|0|0.6|0|1 Glas=125|Wein
Wasser|0|0|0|0|0|0|0|1 Glas=250|Mineralwasser,Leitungswasser
Eistee|20|0|5|0|0|5|0|1 Glas=250|Ice Tea
Limonade|38|0|9.4|0|0|9.4|0|1 Glas=250|Zitronenlimonade,Fanta,Sprite
Cappuccino|40|2.2|3.2|1.9|0|3.2|1.2|1 Tasse=150|
Milchkaffee|40|2.3|3.3|2|0|3.3|1.3|1 Glas=250|Latte Macchiato,Café Latte
Kakaogetränk|70|3.3|10|2|0.3|9|1.2|1 Glas=200|Kakao,Schokomilch
# Gerichte
Wiener Schnitzel|270|20|13|15|1|1|4|1 Stück=200|Schnitzel paniert,Schweinsschnitzel paniert
Pizza Margherita|250|11|31|9|2|3|4|1 Stück=350|Pizza
Pommes frites (frittiert)|300|3.5|38|15|3|0.5|2|1 Portion=150|Pommes,Fritten
Pommes frites (Backofen)|150|2.7|24|5|2.5|0.5|0.5|1 Portion=150|Pommes TK
Döner Kebab|220|13|20|10|2|3|3|1 Stück=300|Kebab,Döner
Hamburger|250|13|28|10|1.5|5|4|1 Stück=150|Burger,Cheeseburger
Lasagne|140|7|13|6.5|1.2|3|3|1 Portion=350|
Gemüsesuppe|25|0.9|4|0.5|1.2|2|0.1|1 Teller=300|Suppe
Hühnersuppe|25|2|2|0.8|0.3|0.5|0.3|1 Teller=300|Suppe,Hühnerbrühe
Tomatensuppe|40|1|6|1.4|0.8|4|0.5|1 Teller=300|Suppe
Linseneintopf|90|5|13|2|3|1.5|0.5|1 Teller=350|Linsensuppe
Rindsgulasch|130|12|4|7|0.6|2|2.6|1 Portion=300|Gulasch
Spaghetti Bolognese|140|7|17|5|1.5|3|2|1 Portion=400|Nudeln mit Hackfleischsauce
Chili con Carne|110|8|10|4|3|2|1.5|1 Portion=350|
Sushi (Maki)|140|4|28|1|1|3|0.2|1 Stück=25|Maki,Sushi
`,m=`Standarddatenbank`,h=e=>{if(e==null||e.trim()===``)return;let t=Number(e.replace(`,`,`.`));return Number.isFinite(t)?t:void 0},g=e=>`base-${i(e).replace(/[^a-z0-9]+/g,`-`).replace(/^-|-$/g,``)}`;function _(e=p){let t=[];for(let n of e.split(`
`)){let e=n.trim();if(!e||e.startsWith(`#`))continue;let[r,i,a,o,s,c,l,u,d,f]=e.split(`|`),p=h(i),m=h(a),_=h(o),v=h(s);if(!r||p==null||m==null||_==null||v==null)continue;let y=h(c),b=h(l),x=h(u);t.push({key:g(r),name:r.trim(),per100:{kcal:p,protein:m,carbs:_,fat:v,...y==null?{}:{fibre:y},...b==null?{}:{sugar:b},...x==null?{}:{satFat:x}},...f?.trim()?{synonyms:f.split(`,`).map(e=>e.trim()).filter(Boolean)}:{},servings:(d??``).split(`;`).map(e=>e.split(`=`)).filter(e=>e.length===2&&Number(e[1])>0).map(([e,t])=>({name:e.trim(),grams:Number(t)})),trusted:!0})}return t}async function v(e){return n.foods.where(`barcode`).equals(e).first()}async function y(e){let r=!f(e.per100).ok;return n.transaction(`rw`,n.foods,async()=>{let i=e.barcode?await n.foods.where(`barcode`).equals(e.barcode).first():void 0;if(i){let t={...i,...e,servings:e.servings??i.servings,flagged:r,updatedAt:new Date().toISOString()};return await n.foods.put(t),t}let a=t({...e,servings:e.servings??[],flagged:r});return await n.foods.add(a),a})}async function b(e){await n.foods.put({...e,flagged:!f(e.per100).ok,updatedAt:new Date().toISOString()})}async function x(e){await n.foods.delete(e)}async function S(e=20){let t=[];return await n.foods.orderBy(`lastUsedAt`).reverse().until(()=>t.length>=e).each(e=>{e.lastUsedAt&&t.push(e)}),t}async function C(){return(await n.foods.where(`source`).anyOf(`off`,`custom`).toArray()).sort((e,t)=>e.name.localeCompare(t.name))}async function w(t,r){let i=new Date().toISOString(),a=t.map(e=>({id:`list:${e.key}`,name:e.name,source:`list`,per100:e.per100,servings:e.servings??[],...e.synonyms?.length?{synonyms:e.synonyms}:{},flagged:!e.trusted&&!f(e.per100).ok,createdAt:i,updatedAt:i}));return await n.transaction(`rw`,n.foods,n.settings,async()=>{let t=new Set(a.map(e=>e.id)),o=await n.foods.where(`source`).equals(`list`).toArray(),s=new Map(o.map(e=>[e.id,e]));await n.foods.bulkDelete(o.filter(e=>!t.has(e.id)).map(e=>e.id)),await n.foods.bulkPut(a.map(e=>{let t=s.get(e.id);return t?{...e,createdAt:t.createdAt,lastUsedAt:t.lastUsedAt,lastPortionG:t.lastPortionG}:e})),await e(`foodList`,{name:r,count:a.length,importedAt:i})}),a.length}async function T(){if(await r(`baseFoodsVersion`)>=1)return;let t=await r(`foodList`);t&&t.name!==`Standarddatenbank`||await w(_(),m),await e(`baseFoodsVersion`,1)}async function E(){await n.transaction(`rw`,n.foods,n.settings,async()=>{await n.foods.where(`source`).equals(`list`).delete(),await e(`foodList`,null)})}export{l as _,S as a,T as c,a as d,c as f,s as g,u as h,C as i,b as l,f as m,v as n,E as o,d as p,w as r,y as s,x as t,m as u};
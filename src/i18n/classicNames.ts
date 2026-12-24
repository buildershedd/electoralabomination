// Latin and Old English names: what classic.ts builds from. Rows are "English|Latin|Old English"; an empty
// field means the rules make the name. Latin is stored with U and J-less I; the inscription style is added when
// it is shown. Sources: the owner's own forms (Petricula, Ancoraticum, Tocium, Sevolum); the Latin and Old
// English Wikipedias (la., ang.wikipedia.org), which use attested names where there are any; and names made by
// the owner's rules (see classic.ts).

/** States, provinces and countries, by place id. */
export const PLACES = `
AB|Alberta|Æþelbeorhtland
AK|Alasca|Alasca
AL|Alabama|Alabama
AR|Arcansia|Arcansæs
AS|Samoa Americana|Americanisc Samoa
AZ|Arizona|Arisona
BC|Columbia Britannica|Bryttisc Columbia
CA|California|California
CO|Colorata|Rēadland
CT|Connecticuta|Connecticut
CU|Cuba|Cuba
DC|Districtus Columbiae|Columbia Scīr
DE|Delavaria|Delawaru
FL|Florida|Blōstmland
GA|Georgia|Georgia
GL|Groenlandia|Grēnland
GU|Guama et Insulae Marianae Septentrionales|Guam and Norþ Marīanīega
HI|Havaii|Hawaīeg
IA|Iova|Iowa
ID|Idahum|Idaha
IL|Illinoesia|Illinoisland
IN|Indiana|Indealand
JP|Iaponia|Iapan
KP|Corea Septentrionalis|Norþ Corea
KR|Corea Australis|Sūþ Corea
KS|Cansia|Cansas
KY|Centuccia|Centuccig
LA|Ludoviciana|Hlūdwīgland
MA|Massachusetta|Massecusett
MB|Manitoba|Manitoba
MD|Terra Mariae|Marīanland
ME|Cenomannia|Mægenland
MI|Michigania|Miscegan
MN|Minnesota|Minnesota
MO|Missuria|Missuri
MS|Mississippia|Mississippi
MT|Montana|Muntland
NB|Novum Brunsvicum|Nīwe Brūneswīc
NC|Carolina Septentrionalis|Norþ Ceorlesland
ND|Dacota Septentrionalis|Norþ Dacota
NE|Nebrasca|Nebrasca
NH|Nova Hantonia|Nīwe Hāmtūnscīr
NJ|Nova Caesarea|Nīwe Iersīeg
NL|Terra Nova et Labrador|Nīwfunden Land and Labrador
NM|Novum Mexicum|Nīwe Mexica
NS|Nova Scotia|Nīwe Scotland
NT|Territoria Septentrionalia|Norþerne Land
NV|Nivata|Snāwland
NY|Novum Eboracum|Nīwe Eoforwīc
OH|Ohium|Ohia
OK|Oclahoma|Oclahoma
ON|Ontarium|Ontaria
OR|Oregonia|Oregon
PA|Pennsylvania|Pennesweald
PE|Insula Principis Eduardi|Æþelinges Ēadweardes Īeg
PH|Philippinae|Filippinīega
PR|Portus Dives et Insulae Virginum|Rīce Port and Mædenīega
QC|Quebecum|Cwebec
RI|Insula Rhodensis|Rōdesīeg
SC|Carolina Australis|Sūþ Ceorlesland
SD|Dacota Australis|Sūþ Dacota
SK|Saskatcheuania|Sascatcewan
TN|Tennesia|Tennessi
TX|Texia|Texas
UT|Uta|Utah
VA|Virginia|Fǣmnland
VE|Venetiola|Lȳtel Fenetia
VT|Viridimontium|Grēnedūn
WA|Vasingtonia|Wassingatūn
WI|Visconsinia|Wisconsin
WV|Virginia Occidentalis|West Fǣmnland
WY|Vyomingia|Wyoming
AG|Aquae Calidae|Hātwæteru
BJ|California Inferior|Niþera California
BS|California Inferior Australis|Sūþ Niþera California
CP|Campechum|Campece
CS|Chiapa|Ceapas
CH|Chihuahua|Ceowawa
CX|Mexicopolis|Mexicaceaster
CF|Coahuila|Coahwila
CL|Colima|Colima
DG|Durangum|Duranga
GT|Guanaxuatum|Gwanahwata
GR|Guerrerum|Gerrera
HG|Hidalgum|Hidalga
JA|Xalisca|Halisca
MX|Civitas Mexici|Mexicarīce
MC|Mechoacana|Micoacan
ML|Morelum|Morelos
NA|Naiarita|Naiarit
NX|Nova Legio|Nīwe Leon
OA|Oaxaca|Wahaca
PU|Puebla|Folcburg
QT|Queretarum|Ceretara
QR|Quintana Roo|Cintana Roo
SP|Sanctus Ludovicus Potosiensis|Sanct Hlūdwīg Potosi
SI|Sinaloa|Sinaloa
SO|Sonora|Sonora
TB|Tabasca|Tabasca
TM|Tamaulipa|Tamaulipas
TL|Tlaxcala|Tlascala
VZ|Vera Crux|Sōþe Rōd
YU|Yucatania|Yucatan
ZA|Zacatecae|Sacatecas
DR|Respublica Dominicana|Dominicanisc Cynewīse
HT|Haitia|Haitīeg
JM|Iamaica|Iamaica
BH|Bahamae|Bahamaīega
BZ|Beliza|Belise
GM|Guatimala|Gwatemala
SV|Salvatoria|Hǣlendland
HN|Honduria|Dēopland
NG|Nicaragua|Nicaragua
CR|Ora Dives|Rīce Rima
PN|Panama|Panama
AN|Antiqua et Barbuda|Ealdīeg and Barbuda
BB|Barbata|Barbadas
DM|Dominica|Dominica
GD|Granata|Granada
KN|Sanctus Christophorus et Nives|Sanct Cristoforus and Nefis
LC|Sancta Lucia|Sancte Lūcie
VC|Sanctus Vincentius|Sanct Fincentius
TT|Trinitas et Tabacum|Þrīnes and Tobaga
EN|Anglia|Englaland
SL|Scotia|Scotland
WL|Cambria|Wealas
NI|Hibernia Septentrionalis|Norþ Īrland
CW|Cornubia|Cornwealas
IE|Hibernia|Īrland
IS|Islandia|Īsland
AFG|Afgania|Æfganland
ALB|Albania|Albanland
DZA|Algerium|Algeria
AND|Andorra|Andorra
AGO|Angolia|Angola
AIA|Anguilla|Ǣlīeg
ARER|Interamnia|Betwēonēaland
ARCT|Catamarca|Catamarca
ARCC|Chacum|Ceaca
ARCH|Chubutia|Ciubut
ARCA|Bonus Aer|Gōdwindburg
ARCB|Corduba|Cordofa
ARCR|Fluenta|Strēamas
ARFO|Formosa|Wlitigland
ARJU|Iuiuia|Huhui
ARLP|Pampa|Pampa
ARLR|Rioia|Rioha
ARMZ|Mendotia|Mendosa
ARMI|Missiones|Ǣrendu
ARNQ|Neuquenia|Neucen
ARRN|Flumen Nigrum|Blæcēa
ARSA|Salta|Salta
ARSJ|Sanctus Ioannes|Sanct Iōhannes
ARSL|Sanctus Ludovicus|Sanct Hlūdwīg
ARSC|Sancta Crux|Hālig Rōd
ARSF|Sancta Fides|Hālig Gelēafa
ARSE|Sanctus Iacobus Aestuarii|Sanct Iācob æt Flēote
ARTF|Terra Ignium|Fȳrland
ARTU|Tucumania|Tucuman
ARBA|Provincia Bonaeropolitana|Gōdwindscīr
ARM|Armenia|Armenia
ABW|Aruba|Arubīeg
AUNS|Nova Cambria Australis|Nīwe Sūþwealas
AUVI|Victoria|Sigeland
AUQL|Terra Reginae|Cwēneland
AUSA|Australia Australis|Sūþ Australia
AUWA|Australia Occidentalis|West Australia
AUTS|Tasmania|Tasmanīeg
AUNT|Territorium Septentrionale|Norþland
AUAC|Territorium Capitale Australiae|Australisc Hēafodland
ATBU|Burgenlandia|Burgland
ATKA|Carinthia|Carendre
ATNO|Austria Inferior|Niþera Ēastrīce
ATOO|Austria Superior|Ufera Ēastrīce
ATSA|Salisburgum|Sealtburg
ATST|Styria|Stīermearc
ATTI|Tirolis|Tirol
ATVO|Vorarlberga|Forearlbeorg
ATWI|Vindobona|Wien
AZE|Atropatene|Aserbaigan
BHR|Baharina|Bahrain
BGD|Bangladesa|Bangladesc
BLR|Ruthenia Alba|Hwītrusland
BEBR|Bruxellae|Brōcsele
BEVL|Flandria|Flandran
BEWA|Vallonia|Wealhland
BEN|Beninum|Benin
BMU|Bermuda|Beormūdīega
BTN|Butania|Butan
BOL|Bolivia|Bolifia
BIH|Bosnia et Herzegovina|Bosna and Heretogland
BWA|Botsuana|Botswana
BRRR|Roraima|Roraima
BRAP|Amapa|Amapa
BRAM|Amazonia|Amazanaland
BRPA|Para|Para
BRMA|Maragnania|Maranian
BRCE|Siara|Seara
BRRN|Flumen Magnum Septentrionale|Norþ Micelēa
BRPB|Parahyba|Paraiba
BRPI|Piauia|Piaui
BRPE|Pernambucum|Pernambuc
BRAL|Lacunae|Meras
BRAC|Acria|Acra
BRRO|Rondonia|Rondonia
BRSE|Seregippium|Sergip
BRTO|Tocantinia|Tocantins
BRBA|Baia|Byhtland
BRMT|Silva Densa|Þiccwudu
BRGO|Goiasia|Goias
BRDF|Districtus Foederalis|Hēafodscīr
BRMG|Fodinae Generales|Gemǣne Delfas
BRES|Spiritus Sanctus|Hālig Gāst
BRMS|Silva Densa Australis|Sūþ Þiccwudu
BRRJ|Flumen Ianuarium|Gēolēa
BRSP|Sanctus Paulus|Sanct Pāwel
BRPR|Parana|Parana
BRSC|Sancta Catharina|Sancte Caterine
BRRS|Flumen Magnum Australe|Sūþ Micelēa
VGB|Insulae Virginum Britannicae|Bryttisce Mædenīega
BRN|Bruneium|Brunei
BGR|Bulgaria|Pulgaraland
BFA|Burcina Fasum|Burcina Fasa
BDI|Burundia|Burundi
KHM|Cambosia|Cambodia
CMR|Cammarunia|Camerun
CPV|Caput Viride|Grēnenæss
CYM|Insulae Caimanae|Cægmanīega
CAF|Respublica Africae Mediae|Middelaffrica
TCD|Tzadia|Cead
CHL|Chilia|Cile
CNHI|Hainania|Hainan
CNGX|Quansia|Gwangsi
CNFJ|Fochiena|Fucian
CNYN|Iunnania|Iunnan
CNGZ|Queichea|Gwiciu
CNJX|Quiansia|Ciangsi
CNHN|Hunania|Hunan
CNZJ|Cechiania|Ceciang
CNSH|Sciamhaevum|Scanghai
CNCQ|Chungkina|Ciungcing
CNHB|Hupeia|Hubei
CNSC|Suchuenia|Secwan
CNAH|Anhuia|Anhui
CNJS|Chiamsua|Ciangsu
CNHA|Honania|Henan
CNXZ|Tibetum|Tibet
CNSD|Xantonia|Scandong
CNQH|Cinghaia|Cinghai
CNNX|Ninghia|Ningsia
CNSN|Xensia|Scænsi
CNTJ|Tiencinum|Tiencin
CNSX|Xansia|Scansi
CNBJ|Pechinum|Pecing
CNGS|Cansua|Gansu
CNHE|Hopeia|Hebei
CNLN|Leaotunia|Liauning
CNJL|Girinia|Gilin
CNXJ|Sinchiangia|Sinciang
CNNM|Mongolia Interior|Innera Mongolland
CNHL|Heilungchiangia|Heilungciang
CNMO|Macaum|Macau
CNHK|Hongcongum|Hongcong
CNGD|Cantonia|Cantun
COL|Columbia|Columbia
COM|Insulae Comorianae|Comorīega
COK|Insulae Coqui|Cōces Īega
HRV|Croatia|Horigtaland
CUW|Curassavia|Curasīeg
CYP|Cyprus|Cipros
CZE|Cechia|Bēmeland
CIV|Litus Eburneum|Elpendbānrima
COD|Respublica Democratica Congensis|Folcwealdend Congo
DNK|Dania|Denemearc
DJI|Gibutum|Gibuti
ECU|Aequatoria|Emnihtland
EGY|Aegyptus|Ægyptaland
GNQ|Guinea Aequatorialis|Emnihtlic Guinea
ERI|Erythraea|Eriþrea
EST|Estonia|Ēstland
SWZ|Suazia|Swasiland
ETSN|Nationes et Populi Australes|Sūþerne Þēoda and Folc
ETSO|Regio Somalica|Somalaland
ETAF|Afaria|Afar
ETAM|Amhara|Amhara
ETTI|Tigraia|Tigra
ETBE|Benisangul et Gumuz|Beniscangul and Gumus
ETGA|Gambela|Gambela
ETOR|Oromia|Oromia
ETDD|Dire Dava|Dire Dawa
ETAA|Neanthopolis|Nīwe Blōstm
ETHA|Hararia|Harar
FRO|Faeroae|Fǣrīega
FJI|Vitia|Fīgīega
FIN|Finnia|Finnland
FRIF|Insula Franciae|Francena Īeg
FRCV|Centrum et Vallis Ligeris|Middel and Ligerdæl
FRBF|Burgundia et Liber Comitatus|Burgendaland and Frēoscīr
FRNO|Normannia|Normandig
FRHF|Alta Franciae|Ufera Francland
FRGE|Magnus Oriens|Micel Ēast
FRPL|Pagi Ligeris|Ligerland
FRBR|Britannia Minor|Lǣsse Bryten
FRNA|Nova Aquitania|Nīwe Equitania
FROC|Occitania|Occitania
FRAR|Arvernia, Rhodanus, Alpes|Arfern, Rodan and Alpis
FRPA|Provincia, Alpes, Litus Caeruleum|Profentse, Alpis and Hǣwen Rima
FRCO|Corsica|Corsica
FRGF|Guiana Gallica|Frencisc Guiana
FRMQ|Martinica|Martinic
FRGP|Guadalupia|Gwadelup
FRRE|Reunio|Edsomnung
FRYT|Maiota|Maiot
PYF|Polynesia Gallica|Frencisc Manigīegland
GAB|Gabonia|Gabon
GMB|Gambia|Gambia
GEO|Georgia|Georgia
DEBW|Badenia et Virtembergia|Baþum and Wyrtenbeorg
DEBY|Bavaria|Bægwaraland
DEBE|Berolinum|Berlin
DEBB|Brandenburgum|Brandanburg
DEHB|Brema|Bremeneburg
DEHH|Hamburgum|Hammaburg
DEHE|Hassia|Hætwaraland
DEMV|Megalopolis et Pomerania Citerior|Micelburg and Forepommerland
DENI|Saxonia Inferior|Niþera Seaxland
DENW|Rhenania Septentrionalis et Vestfalia|Norþ Rīnland and Westfalaland
DERP|Rhenania et Palatinatus|Rīnland and Palentse
DESL|Saravia|Sarland
DESN|Saxonia|Seaxland
DEST|Saxonia et Anhaltum|Seaxland and Anhalt
DESH|Slesvicum et Holsatia|Sillende and Holtsǣte
DETH|Thuringia|Þyringaland
GHA|Gana|Gana
GIB|Calpe|Calpis
GRC|Graecia|Crēcland
GGY|Sarnia|Gernesīeg
GIN|Guinea|Guinea
GNB|Guinea Bissaviensis|Guinea Bissau
GUY|Guiana|Guiana
HUN|Hungaria|Ungerland
INAR|Arunacala Pradesa|Arunacalland
INAS|Assamia|Assam
INCH|Candigara|Candigarh
INKA|Carnatica|Carnataca
INMN|Manipura|Manipur
INML|Megalaia|Megalaia
INMZ|Mizoramia|Misoram
INNL|Nagalandia|Nagaland
INPB|Pentapotamia|Fīfēaland
INRJ|Raiastania|Raiastland
INSK|Siccimum|Siccim
INTR|Tripura|Tripura
INUT|Uttaracanda|Uttaracand
INTG|Telangana|Telangana
INBR|Bihara|Bihar
INKL|Cerala|Cerala
INMP|Madhya Pradesa|Madhyaland
INAN|Insulae Andamanenses et Nicobarenses|Andamanīega and Nicobarīega
INGJ|Guzarata|Gugerat
INLD|Laccadivae|Laccadīfīega
INOR|Odisa|Odisa
INDH|Dadra, Nagar Haveli, Damanum et Dium|Dadra, Nagar Hafeli, Daman and Diu
INJK|Iammu et Casmiria|Iammu and Cascmir
INCT|Chattisgarhia|Ceattisgarh
INDL|Dellium|Dellig
INGA|Goa|Goa
INHR|Hariana|Hariana
INHP|Himacala Pradesa|Himacalland
INJH|Iharcanda|Iharcand
INTN|Terra Tamulorum|Tamilland
INUP|Uttara Pradesa|Uttarland
INWB|Bengala Occidentalis|West Bengal
INAP|Andhra Pradesa|Andhraland
INPY|Puduceria|Puduceri
INMH|Maharastra|Maharastra
INLA|Ladachia|Ladac
IDBA|Balia|Bali
IDNB|Nusa Tenggara Occidentalis|West Nusa Tenggara
IDBT|Bantamum|Banten
IDJT|Iava Media|Middel Iafa
IDJB|Iava Occidentalis|West Iafa
IDKT|Calimantania Media|Middel Calimantan
IDKS|Calimantania Australis|Sūþ Calimantan
IDKB|Calimantania Occidentalis|West Calimantan
IDST|Celebes Media|Middel Sulawesi
IDGO|Gorontalum|Gorontala
IDSA|Celebes Septentrionalis|Norþ Sulawesi
IDSN|Celebes Australis|Sūþ Sulawesi
IDSG|Celebes Euroaustralis|Sūþēast Sulawesi
IDSR|Celebes Occidentalis|West Sulawesi
IDAC|Achemum|Ace
IDBE|Benculum|Benculu
IDJA|Iambia|Iambi
IDLA|Lampunga|Lampung
IDRI|Riaua|Riau
IDSB|Sumatra Occidentalis|West Sumatra
IDSS|Sumatra Australis|Sūþ Sumatra
IDSU|Sumatra Septentrionalis|Norþ Sumatra
IDNT|Nusa Tenggara Orientalis|Ēast Nusa Tenggara
IDMA|Moluccae|Maluca
IDMU|Moluccae Septentrionales|Norþ Maluca
IDJI|Iava Orientalis|Ēast Iafa
IDBB|Banca et Bilitona|Banca and Belitung
IDKR|Insulae Riauenses|Riauīega
IDPA|Papua|Papua
IDPB|Papua Occidentalis|West Papua
IDKI|Calimantania Orientalis|Ēast Calimantan
IDKU|Calimantania Septentrionalis|Norþ Calimantan
IDYO|Iogiacarta|Iogiacarta
IDJK|Iacarta|Iacarta
IRN|Persia|Persealand
IRQ|Iraca|Irac
IMN|Monapia|Manīeg
ISR|Israel|Israhēl
ITPM|Pedemontium|Muntfōt
ITVD|Vallis Augustana|Agustdæl
ITLM|Langobardia|Langbeardland
ITTN|Tridentinum et Tirolis Australis|Trident and Sūþ Tirol
ITVN|Venetia|Fenetia
ITFV|Forum Iulium et Venetia Iulia|Friul and Iulisc Fenetia
ITLG|Liguria|Liguria
ITER|Aemilia et Romandiola|Emilia and Rōmania
ITTC|Tuscia|Tuscania
ITUM|Umbria|Umbria
ITMR|Marchia|Mearca
ITLZ|Latium|Latium
ITAB|Aprutium|Aprutse
ITML|Molisium|Molisa
ITCP|Campania|Campania
ITPU|Apulia|Apulia
ITBA|Lucania|Lucania
ITCL|Calabria|Calabria
ITSC|Sicilia|Sicilia
ITSD|Sardinia|Sardinia
JEY|Caesarea|Iersīeg
JOR|Iordania|Iordania
KAZ|Casachia|Casacland
KEN|Cenia|Cenia
KIR|Ciribatia|Ciribati
XKX|Cosovia|Cosofa
KWT|Cuvaitum|Cuwait
KGZ|Cirgisia|Cirgisland
LAO|Laotia|Laoland
LVA|Lettonia|Lettland
LBN|Libanus|Libanus
LSO|Lesothum|Lesota
LBR|Liberia|Frēoland
LBY|Libya|Libia
LIE|Lichtenstenum|Lēohtstān
LTU|Lituania|Litwaland
LUX|Luxemburgum|Lȳtelburg
MDG|Madagascaria|Madagascar
MWI|Malavia|Malawi
MYSL|Selangoria|Selangor
MYJH|Iohoria|Iohor
MYKL|Cuala Lumpuria|Cwala Lumpur
MYML|Malacca|Malacca
MYNS|Novem Civitates|Nigon Rīcu
MYSA|Saba|Sabah
MYSK|Saravacia|Sarawac
MYKN|Celantania|Celantan
MYPJ|Putraiaia|Putraiaia
MYTR|Terengania|Terenganu
MYPH|Pahangia|Pahang
MYKD|Cedaha|Cedah
MYPL|Perlisia|Perlis
MYPK|Peracum|Perac
MYPG|Penanga|Penang
MYLA|Labuana|Labuan
MDV|Insulae Maldivae|Maldīfīega
MLI|Malia|Mali
MLT|Melita|Melita
MHL|Insulae Marsalienses|Mearhscealces Īega
MRT|Mauritania|Mauritania
MUS|Mauritia|Mauricius
FSM|Micronesia|Lȳtelīegland
MDA|Moldavia|Moldawland
MCO|Monoecus|Monaca
MNG|Mongolia|Mongolland
MNE|Mons Niger|Sweartbeorg
MAR|Marocum|Marocland
MOZ|Mozambicum|Mosambic
MMR|Birmania|Burma
NAM|Namibia|Namibland
NRU|Naurua|Nauru
NPL|Nepalia|Nepal
NLGR|Groninga|Groninga
NLDR|Drenthia|Þrenþe
NLUT|Traiectum|Uttreht
NLFL|Flevolandia|Flēfoland
NLOV|Transisalania|Ofer Īsel
NLNH|Hollandia Septentrionalis|Norþ Holtland
NLGE|Geldria|Gelderland
NLZH|Hollandia Australis|Sūþ Holtland
NLFR|Frisia|Frīsland
NLNB|Brabantia Septentrionalis|Norþ Brabant
NLLI|Limburgum|Limburg
NLZE|Zelandia|Sǣland
NCL|Nova Caledonia|Nīwe Caledonia
NZL|Nova Zelandia|Nīwe Sǣland
NER|Nigritania|Nigerland
NGCR|Flumen Crucis|Rōdēa
NGFC|Territorium Capitale Foederale|Hēafodland
NGOG|Ogunia|Ogun
NGOY|Oium|Oya
NGSO|Socotum|Socota
NGZA|Zamfara|Samfara
NGLA|Lacupolis|Mereburg
NGAK|Acua Ibom|Acwa Ibom
NGBY|Baielsa|Baielsa
NGON|Ondum|Onda
NGDE|Delta|Delta
NGRI|Flumina|Ēaland
NGKW|Cuara|Cwara
NGKO|Cogia|Cogi
NGBE|Benue|Benue
NGBO|Bornum|Borna
NGKT|Catsina|Catsina
NGPL|Alta Planities|Hēahfeld
NGED|Edum|Eda
NGJI|Iigava|Iigawa
NGAN|Anambra|Anambra
NGKN|Canum|Cana
NGNA|Nasarava|Nasarawa
NGKE|Cebbia|Cebbi
NGIM|Imum|Ima
NGGO|Gombia|Gombe
NGAD|Adamava|Adamawa
NGYO|Iobia|Iobe
NGAB|Abia|Abia
NGEK|Ecitia|Eciti
NGOS|Osunum|Osun
NGBA|Bauchia|Bauci
NGNI|Nigria|Niger
NGKD|Caduna|Caduna
NGEN|Enugua|Enugu
NGTA|Taraba|Taraba
NGEB|Ebonia|Eboni
MKD|Macedonia Septentrionalis|Norþ Mæcedonia
NOR|Norvegia|Norþweg
OMN|Omania|Oman
PKBA|Belucistania|Balocland
PKSD|Sindia|Sind
PKGB|Gilgit et Baltistania|Gilgit and Baltland
PKJK|Casmiria Libera|Frēo Cascmir
PKKP|Caibaria et Terra Pactunorum|Haiber and Pahtunaland
PKPB|Pentapotamia|Fīfēaland
PKIS|Islamabada|Islamburg
PLW|Palauia|Palau
PSE|Palaestina|Palestina
PNG|Papua et Nova Guinea|Papua and Nīwe Guinea
PRY|Paraquaria|Paracwaria
PER|Peruvia|Peru
PLPK|Subcarpatia|Undercarpat
PLPD|Podlachia|Podlacia
PLLD|Lodzia|Lods
PLDS|Silesia Inferior|Niþera Silesia
PLOP|Opolia|Opola
PLSK|Sancta Crux|Hālig Rōd
PLMZ|Masovia|Masofia
PLWP|Polonia Maior|Māra Polaland
PLMA|Polonia Minor|Lǣsse Polaland
PLLB|Lubussa|Lubusc
PLKP|Cuiavia et Pomerania|Cuiafia and Pommerland
PLPM|Pomerania|Pommerland
PLZP|Pomerania Occidentalis|West Pommerland
PLLU|Lublinum|Lublin
PLWN|Varmia et Masuria|Warmia and Masuria
PLSL|Silesia|Silesia
PRT|Portugallia|Portugal
QAT|Catara|Catar
COG|Respublica Congensis|Cynewīse Congo
ROU|Romania|Rumania
RUAL|Territorium Altaicum|Altaimearc
RUMR|Mordovia|Mordwaland
RUTU|Tula|Tula
RUKN|Curganum|Curgan
RUIN|Ingussetia|Ingusland
RUKY|Chantia et Mansia|Hantland and Mansland
RUKI|Cirovia|Cirof
RUKO|Comia|Comiland
RUKS|Costroma|Costroma
RUKR|Crasnoiarscum|Crasnoiarsc
RUZA|Transbaicalia|Begeondan Baical
RUSV|Sverdlovia|Sferdlofsc
RUVG|Volgopolis|Folgaburg
RUIR|Ircutium|Ircutsc
RUPM|Permia|Beormaland
RUPS|Pscovia|Pscof
RURO|Rostovia|Rostof
RURY|Resania|Riasan
RUAD|Adygeia|Adigea
RUSM|Samara|Samara
RUKK|Chacassia|Hacasland
RUTA|Tambovia|Tambof
RUTT|Tataria|Tataraland
RUTO|Tomium|Tomsc
RUNZ|Novogardia Inferior|Niþera Nīweburg
RUKX|Carelia|Carelia
RUAK|Archangelopolis|Hēahengelburg
RUAS|Astrachanum|Astrahan
RUBE|Bielogroda|Hwītburg
RUBR|Branscum|Briansc
RUBU|Buriatia|Buriatland
RUCE|Cecenia|Cecenland
RUCH|Celiabinscum|Celiabinsc
RUCU|Ciuvassia|Ciufascland
RUTN|Tumenia|Tiumen
RUSE|Ossetia Septentrionalis et Alania|Norþ Osetland and Alania
RUPE|Pensa|Pensa
RUAM|Amuria|Amur
RUKB|Cabardia et Balcaria|Cabardland and Balcarland
RUKD|Crasnodaria|Crasnodar
RUKU|Curscum|Cursc
RULE|Regio Leninopolitana|Leninburgscīr
RUME|Mari El|Mariland
RUMO|Moscua|Moscwa
RUMS|Regio Moscuensis|Moscwascīr
RUMU|Murmania|Murmansc
RUNE|Nenetia|Nenetsland
RUNG|Novogardia|Nīweburg
RUNS|Novosibiria|Nīwsibirsc
RUOM|Omium|Omsc
RUOL|Orelia|Oriol
RUSP|Petropolis|Sanct Petres Burg
RUSK|Sachalinia|Sahalin
RUSA|Iacutia|Iacutland
RUSR|Saratovia|Saratof
RUSL|Smolenscum|Smolensc
RUST|Stauropolis|Rōdburg
RUTY|Tuva|Tufa
RUTV|Tueria|Twer
RUUD|Udmurtia|Udmurtland
RUKA|Caluga|Caluga
RULI|Lipetscum|Lipetsc
RUMA|Magadanum|Magadan
RUUL|Ulianovia|Ulianofsc
RUVL|Vladimiria|Fladimir
RUVO|Vologda|Fologda
RUYR|Iaroslavia|Iaroslaf
RUVR|Voronegia|Foronetsc
RUYA|Iamalia et Nenetia|Iamal and Nenetsland
RUAR|Respublica Altaica|Altaicynewīse
RUIV|Ivanovia|Ifanofa
RUYE|Regio Autonoma Iudaica|Iūdēisc Sylfwealdscīr
RUKL|Calmuccia|Calmycland
RUKM|Camtschatca|Camceatca
RUKC|Caraciaia et Circassia|Caraceai and Cercesland
RUKE|Cemerovia|Cemerofa
RUKH|Chabarovia|Habarofsc
RUCK|Ciucotca|Ciucotca
RUDA|Daghestania|Dagestland
RUKG|Regiomontium|Cyningesbeorg
RUOR|Orenburgum|Orenburg
RUPR|Territorium Maritimum|Sǣmearc
RUBA|Baschiria|Bascirland
RWA|Ruanda|Rwanda
MAF|Sanctus Martinus|Sanct Martīn
WSM|Samoa|Samoa
SMR|Sanctus Marinus|Sanct Marīnus
SAU|Arabia Saudiana|Saudisc Arabia
SEN|Senegalia|Senegal
SRB|Serbia|Surfaland
SYC|Insulae Seisellenses|Seiscellīega
SLE|Mons Leoninus|Lēonbeorg
SGP|Singapura|Singapur
SXM|Sanctus Martinus Nederlandicus|Niþerlendisc Sanct Martīn
SVK|Slovacia|Slofacland
SVN|Slovenia|Slofenland
SLB|Insulae Salomonis|Salomones Īega
SOM|Somalia|Somalia
ZAEC|Caput Orientale|Ēastnæss
ZAFS|Civitas Libera|Frēorīce
ZAGP|Gautenga|Gauteng
ZAKZ|Terra Zuluorum et Natalis|Sululand and Natal
ZALP|Limpopum|Limpopa
ZAMP|Mpumalanga|Mpumalanga
ZANW|Regio Septentrio-Occidentalis|Norþwest
ZANC|Caput Septentrionale|Norþnæss
ZAWC|Caput Occidentale|Westnæss
SSD|Sudania Australis|Sūþ Sudan
ESCN|Insulae Canariae|Hundīega
ESML|Melilla|Melilla
ESCE|Septa|Septa
ESRI|Rioia|Rioha
ESPV|Vasconia|Wascaland
ESNC|Navarra|Nafarra
ESMC|Murcia|Murcia
ESMD|Matritum|Madrid
ESGA|Gallaecia|Galicia
ESEX|Extrema Durii|Extremadura
ESVC|Valentia|Falentia
ESCT|Catalaunia|Catalonia
ESCM|Castella et Manica|Castelland and Manca
ESCL|Castella et Legio|Castelland and Leon
ESCB|Cantabria|Cantabria
ESIB|Insulae Baleares|Balearīega
ESAS|Asturia|Asturia
ESAR|Aragonia|Aragon
ESAN|Vandalitia|Wendelland
LKA|Taprobane|Taprabane
SDN|Sudania|Sudan
SUR|Surinamia|Surinam
SWE|Suecia|Swēoland
CHAG|Argovia|Argē
CHAR|Abbatis Cella Exterior|Ūterra Abbodes Cella
CHAI|Abbatis Cella Interior|Innera Abbodes Cella
CHBL|Basilea Rustica|Baselland
CHBS|Basilea Urbs|Baselburg
CHBE|Berna|Bern
CHFR|Friburgum|Frēoburg
CHGE|Genava|Genefa
CHGL|Glarona|Glarus
CHGR|Raetia|Grǣgland
CHJU|Iura|Iura
CHLU|Lucerna|Lucern
CHNE|Novum Castrum|Nīwcastel
CHNW|Subsilvania Inferior|Niþera Wudu
CHOW|Subsilvania Superior|Ufera Wudu
CHSH|Scaphusia|Sciphūsas
CHSZ|Suitia|Swits
CHSO|Solodurum|Soloþurn
CHSG|Sanctus Gallus|Sanct Gall
CHTG|Turgovia|Þurgē
CHTI|Ticinum|Ticin
CHUR|Urania|Uri
CHVS|Vallesia|Dælland
CHVD|Pagus Valdensis|Wad
CHZG|Tugium|Tug
CHZH|Turicum|Turic
SYR|Syria|Syria
STP|Sanctus Thomas et Princeps|Sanct Tōmas and Æþeling
TWN|Taivania|Taiwan
TJK|Tagicia|Tagicland
TZA|Tanzania|Tansania
THA|Thailandia|Tailand
TLS|Timoria Orientalis|Ēast Timor
TGO|Togum|Toga
TON|Tonga|Tonga
TUN|Tunesia|Tunisland
TUR|Turcia|Tyrcland
TKM|Turcomannia|Tyrcmannland
TCA|Insulae Turcenses et Caicenses|Turca and Caicos Īega
TUV|Tuvalua|Tufalu
UGA|Uganda|Uganda
UKR|Ucraina|Ucraina
AEAZ|Abudabia|Abu Dabi
AEAJ|Agmania|Agman
AEDU|Dubaia|Dubai
AEFU|Fugaira|Fugaira
AERK|Rasalchaima|Ras al-Haima
AESH|Sargia|Scarga
AEUQ|Ummalcuvaina|Umm al-Cuwain
URY|Uraquaria|Uracwaria
UZB|Uzbecia|Usbecland
VUT|Vanuatua|Fanuatu
VNM|Vietnamia|Fietnam
WLF|Vallis et Futuna|Wallis and Futuna
ESH|Sahara Occidentalis|West Sahara
YEM|Iemenia|Iemen
ZMB|Zambia|Sambia
ZWE|Zimbabua|Simbabwe`;

/** Cities, towns, counties: whole names. */
export const NAMES = `
Goodnews Bay|Sinus Boni Nuntii|Gōdspellbyht
Abakan|Abacanus|
Aberdeen|Aberdonia|
Abilene|Abilene|Abilene
Abuja|Abugia|
Acapulco|Acapulcum|Acapulca
Accra|Acara Magna|
Adana|Adana|
Addis Ababa|Neanthopolis|Nīwe Blōstm
Adelaide|Adelaidopolis|Æþelhād
Aden|Adana|
Agadez|Agades|
Agra|Agra|
Aguascalientes|Aquae Calidae|Hātwæteru
Ahmedabad|Amedebatum|
Ahvaz|Vasetum|
Akron|Acronium|Hēahnes
Alameda|Populetum|Popelholt
Albany|Albania|Albanig
Albuquerque|Alba Quercus|Hwītāc
Aleppo|Halapia|
Alexandria|Alexandria|Alexandria
Algiers|Algerium|Algier
Allegheny|Allegania|Allegenig
Allentown|Allenopolis|Allentūn
Almaty|Almata|
Amarillo|Flava|Geoluburg
Amman|Philadelphia|
Amsterdam|Amstelodamum|Amstelfordamm
Anaheim|Anahemium|Annanhām
Anchorage|Ancoraticum|Ancorstōw
Ankara|Ancyra|Ancyra
Ann Arbor|Annae Arbores|Annan Trēowu
Annaba|Hippo Regius|
Annapolis|Annapolis|Annanburg
Antananarivo|Tananarivum|
Antioch|Antiochia|Antiochia
Antofagasta|Antofagasta|
Apia|Apia|
Archangel|Archangelopolis|Hēahengelburg
Arequipa|Arequipa|
Arica|Arica|
Arlington|Arlingtonia|Eorlingatūn
Asheville|Villa Fraxinea|Æsctūn
Ashgabat|Asgabata|Ascburg
Asmara|Asmara|
Astrakhan|Astrachanum|
Asunción|Assumptio|Upāstīgnes
Aswan|Syene|
Asyut|Lycopolis|
Athens|Athenae|Athēna
Atlanta|Atlanta|Atlanta
Atlantic City|Urbs Atlantica|Gārsecgceaster
Auckland|Aucopolis|Ācland
Augusta|Augusta|Agusta
Aurora|Aurora|Dægrēd
Austin|Austinia|
Baghdad|Bagdatum|Bagdad
Bahía Blanca|Sinus Albus|Hwītbyht
Baie-Comeau|Sinus Comellianus|
Bakersfield|Campus Pistoris|Bæceresfeld
Baku|Bacua|
Baltimore|Baltimora|Baltimor
Bandar-e-Abbas|Gamronum|
Banghazi|Berenice|
Bangkok|Bancocum|Bangcoc
Bangor|Bangoria|Bancor
Banjul|Baniulum|
Barcelona|Barcino|Barcelona
Bari|Barium|
Barnaul|Barnaulia|
Basra|Basra|
Bath|Aquae Sulis|Baþum
Baton Rouge|Baculum Rubrum|Rēad Stæf
Battle Creek|Rivus Proelii|Gūþbrōc
Bay City|Urbs Sinus|Byhtceaster
Beaumont|Bellomontum|Fægerbeorg
Beaver Falls|Cataractae Castoris|Beofores Wæterfeallas
Bedford|Bedfordia|Bedanford
Beijing|Pechinum|Pecing
Beirut|Berytus|Berytus
Belfast|Belfastum|Belfast
Belgrade|Alba Graeca|Hwītburg
Bellingham|Bellinghamia|Bellingahām
Belmopan|Belmopanum|
Belo Horizonte|Horizon Pulcher|Fægerēage
Belém|Bethleem|Bethleem
Bengaluru|Bengalurum|Bengaluru
Benguela|Benguela|
Benin City|Beninum|
Bentonville|Bentonvilla|Beonettūn
Berbera|Berbera|
Bergen|Berga|Beorgwīn
Berkeley|Berceleia|Beorclēah
Berlin|Berolinum|Berlin
Bern|Berna|Bern
Bernalillo|Bernardulus|Lȳtel Beornheard
Bethlehem|Bethleem|Bethleem
Bhopal|Bhopala|
Big Spring|Fons Magnus|Micel Wyll
Bilbao|Bilbaum|
Billings|Billingum|Billingas
Biloxi|Biloxia|Bilocsi
Binghamton|Binghamtonia|Bynninghāmtūn
Birmingham|Birminghamia|Beormingahām
Bishkek|Pisphecum|
Bismarck|Bismarcia|Bismearc
Bissau|Bissavia|
Bloemfontein|Fons Florum|Blōstmwyll
Bloomington|Bloomingtonia|Blōmingatūn
Boa Vista|Prospectus Bonus|Gōdgesihþ
Boca Raton|Os Muris|Mūsmūþ
Bogota|Bogota|Bogota
Bogotá|Bogota|Bogota
Boise|Silvosa|Wudig
Bordeaux|Burdigala|Burdel
Boston|Bostonia|Bōtwulfes Stān
Boulder|Saxum|Stān
Boulder City|Urbs Saxi|Stānceaster
Bournemouth|Burnemuthum|Burnemūþa
Bowling Green|Pratum Globorum|Clēowengrēne
Bradford|Vadum Latum|Brādford
Brasília|Brasiliopolis|Brasilburg
Bratislava|Bratislavia|
Bratsk|Brattica|
Brazzaville|Brazzapolis|
Brest|Brestia|
Bridgeport|Portus Pontis|Brycgport
Bridgetown|Pontipolis|Brycgtūn
Brisbane|Brisbana|Brisban
Bristol|Bristolium|Brycgstōw
Bronx|Bronxium|Broncs
Brooklyn|Brooclinium|Brōcland
Brownsville|Villa Fusca|Brūntūn
Brussels|Bruxellae|Brōcsele
Bryansk|Branscum|
Bucharest|Bucaresta|Bucarest
Budapest|Budapestinum|Budapest
Buenos Aires|Bonus Aer|Gōdwindburg
Buffalo|Bubalus|Wesend
Bujumbura|Bujumbura|
Bukhara|Bochara|
Bullhead City|Urbs Capitis Tauri|Fearhēafodceaster
Burlington|Burlingtonia|Burlingatūn
Bursa|Prusa|
Busan|Pusanum|Busan
Butte|Collis|Hyll
Cabo de Santo Agostinho|Promunturium Sancti Augustini|Sanct Augustīnus Næss
Cadiz|Gades|Gades
Cairo|Cairus|Cairo
Calgary|Calgaria|Calgarig
Cali|Calia|Cali
Cambridge|Cantabrigia|Grantebrycg
Camden|Camdenia|Campdenu
Campbell River|Flumen Campbellianum|Campbelles Ēa
Campo Grande|Campus Magnus|Micelfeld
Canada|Canada|Canada
Canberra|Camberra|Canberra
Cancun|Cancunum|Cancun
Cancún|Cancunum|Cancun
Cape Coral|Promunturium Corallinum|Corallnæss
Cape Girardeau|Promunturium Girardelli|Girardeaues Næss
Cape Town|Civitas Capitis|Næsstūn
Capitol|Capitolium|Hēafodstede
Capitol Hill|Mons Capitolinus|Heafodhyll
Caracas|Caracae|Caracas
Cardiff|Cardiffa|Cardif
Carson City|Urbs Carsoniana|Carsunaceaster
Cartagena|Carthago Nova|Cartaina
Carthage|Carthago|Cartaina
Casablanca|Domus Alba|Hwīthūs
Casper|Casparus|Cāspar
Castries|Castries|
Catania|Catana|
Cayenne|Caienna|
Cebu|Caebua|
Cedar City|Urbs Cedrorum|Cēderceaster
Cedar Rapids|Cataractae Cedrorum|Cēderstrēamas
Champaign|Campania|Feldland
Chandler|Candelarius|Candelwyrhta
Changsha|Changxa|
Charleston|Carolopolis|Ceorlestūn
Charlestown|Carolopolis|Ceorlestūn
Charlotte|Carolotta|Ceorlotte
Charlottesville|Carolottae Villa|Ceorlottantūn
Charlottetown|Carolottopolis|Ceorlottantūn
Chattanooga|Chattanuga|Cættanōga
Chattogram|Chittagongum|
Chelyabinsk|Celiabinsca|
Chennai|Maderaspatanum|Cennai
Chesapeake|Chesapeacum|Ceosapeac
Chester|Deva|Lēgaceaster
Cheyenne|Chienna|Scian
Chicago|Sicagum|Cicaga
Chicago Heights|Culmina Sicagensia|Cicaga Hēanessa
Chico|Parvulus|Cild
China|Sina|Cina
Chișinău|Chisinovia|
Christchurch|Christopolis|Crīstes Cirice
Chula Vista|Prospectus Pulcher|Fægergesihþ
Cincinnati|Cincinnati|Cincinnatus
Ciudad Guayana|Civitas Guayanensis|
Ciudad Juarez|Urbs Iuaretiana|Hwaresceaster
Clark|Clericus|Clerc
Cleveland|Clevelandia|Clifland
Clinton|Clintonia|Clintūn
Coeur d'Alene|Cor Alenae|Alenan Heorte
Colchester|Camulodunum|Colneceaster
Cologne|Colonia Agrippina|Colne
Colombo|Columbum|
Colorado|Colorata|Rēadland
Colorado Springs|Fontes Coloratenses|Rēadlandes Wyllas
Columbia|Columbia|Columbia
Columbus|Columbopolis|Culfranburg
Columbus Junction|Confluentes Columbi|Columbes Gemōt
Concord|Concordia|Sibbtūn
Constanța|Constantia|
Contra Costa|Ora Adversa|Ongēan Rima
Conway|Conovium|Conweg
Cook|Coquus|Cōc
Copenhagen|Hafnia|Cēapmannahæfen
Coral Gables|Fastigia Corallina|Corallgeblas
Coral Springs|Fontes Corallii|Corallwyllas
Corinth|Corinthus|Corinþ
Corner Brook|Rivus Angularis|Hyrnbrōc
Cornwall|Cornubia|Cornwealas
Corpus Christi|Corpus Christi|Crīstes Līchama
Corumbá|Corumba|
Council Bluffs|Rupes Concilii|Gemōtclifu
Crescent City|Urbs Lunata|Wexendceaster
Culiacán|Culiacana|
Cumberland|Cumbria|Cumbraland
Curitiba|Curitiba|
Cusco|Cuscum|Cusca
Dalian|Daliana|Dalian
Dallas|Dallasium|Dællas
Damascus|Damascus|Damascus
Dar es Salaam|Portus Pacis|Sibbhæfen
Darwin|Darvinia|Dēorwine
Davenport|Davenportus|Dafenport
Dawson Creek|Rivus Dausonis|Dawsones Brōc
Dayton|Daytonia|Dægtūn
Daytona Beach|Litus Daytonense|Dægtūnstrand
Decatur|Decaturia|Decatur
Delaware|Delavaria|Delawaru
Delhi|Dellium|Dellig
Denver|Denverium|Denafær
Derby|Derbia|Dēorabȳ
Des Moines|Monachopolis|Munucaburg
Detroit|Detroitum|Nearu
Devon|Devonia|Defnas
Dhaka|Dacca|Dacca
District of Columbia|Districtus Columbiae|Columbia Scīr
Djenné|Ginea|
Dnipro|Danapris|
Dodge City|Urbs Dodgiana|
Dodoma|Dodoma|
Doha|Doha|
Dorset|Dorsetia|Dornsǣte
Dortmund|Tremonia|
Douala|Duala|
Douglas|Duglasium|Blæcwæter
Dover|Dubris|Dofras
Dresden|Dresda|Dresden
Dubai|Dubaia|Dubai
Dublin|Dublinum|Dyflin
Dubuque|Dubuca|Dubuc
Duluth|Dulutum|Duluþ
Dunedin|Dunedinum|
Durango|Durangum|Duranga
Durban|Durbanum|
Durham|Dunelmum|Dūnholm
Dushanbe|Dusanbia|Mōnandæg
Düsseldorf|Dusseldorpium|Dysselþorp
Eagle Pass|Aquilae Transitus|Earnes Pæþ
East Los Angeles|Angelopolis Orientalis|Ēast Engla Burg
Easton|Villa Orientalis|Ēasttūn
Eau Claire|Aqua Clara|Hlūtor Wæter
Edinburgh|Edinburgum|Ēadwinesburg
Edmonton|Edmontonia|Ēadhelmingtūn
Egypt|Aegyptus|Ægypt
El Paso|Passus|Pæþ
Erie|Eria|Erig
Essex|Essexia|Ēastseaxe
Eugene|Eugenium|Æþelboren
Eureka|Eureca|Ic Funde
Evansville|Evansvilla|Efanestūn
Everett|Everardum|Eoforheard
Exeter|Exonia|Escanceaster
Exmouth|Exmuthum|Exanmūþa
Fairbanks|Ripae Pulchrae|Fægerōfras
Fall River|Flumen Cadens|Feallēa
Fargo|Fargum|Farga
Fayetteville|Fayettevilla|Fayettetūn
Fianarantsoa|Fianarantsoa|
Flagstaff|Hasta Vexilli|Cumbolstæf
Flint|Silex|Flint
Florence|Florentia|Florentia
Florianópolis|Florianopolis|Florianburg
Fond du Lac|Fundus Lacus|Meregrund
Fontana|Fontana|Wyll
Fort Bend|Arx Flexus|Bygefæsten
Fort Good Hope|Arx Bonae Spei|Gōdhopan Fæsten
Fort Lauderdale|Arx Lauderdaliensis|Lauderdæles Fæsten
Fort Myers|Arx Myersiana|Myeres Fæsten
Fort Smith|Arx Fabri|Smiþes Fæsten
Fort Wayne|Arx Vainensis|Wægnfæsten
Fort Worth|Arx Vorthensis|Weorþes Fæsten
Fort-Liberté|Arx Libertatis|Frēodōmes Fæsten
Fort-de-France|Arx Franciae|Francna Fæsten
Fortaleza|Fortalitia|Fæsten
Forteau|Arx Aquae|Wæterfæsten
Frankfurt|Francofurtum|Francford
Franklin|Francus|Frēomann
Fredericton|Fredericopolis|Friþurīcestūn
Freetown|Liberopolis|Frēotūn
Fremont|Mons Liber|Frēomunt
Fresno|Fraxinetum|Æscholt
Ft. Worth|Arx Vorthensis|Weorþes Fæsten
Fuzhou|Focheum|
Gainesville|Gainesvilla|Gǣnestūn
Galveston|Galvestonia|Galfestūn
Gao|Gagos|
Garden City|Urbs Hortensis|Wyrtgeardceaster
Garland|Serta|Bēag
Gary|Garium|Gārig
Gaza City|Gaza|
Gdańsk|Gedanum|Dantsic
Geneva|Genava|Genefa
Genoa|Genua|Genua
Georgetown|Georgiopolis|Geōrgestūn
Gibraltar|Gibraltaria|
Gilbert|Gilbertus|Gīslbeorht
Glasgow|Glasgua|Glesgu
Glendale|Vallis|Denudæl
Glenwood Springs|Fontes Glenvudenses|Glenwuduwyllas
Gloucester|Glevum|Glēawceaster
Godthab|Spes Bona|Gōd Hopa
Goiânia|Goiania|
Grand Forks|Furcae Magnae|Grēat Forcas
Grand Island|Insula Magna|Micel Īeg
Grand Junction|Confluentes Magni|Micel Gemōt
Grand Prairie|Campus Magnus|Micel Feld
Grand Rapids|Magnae Cataractae|Micle Strēamas
Grant|Grantia|Grant
Great Falls|Magnae Cataractae|Micle Wæterfeallas
Greater Bridgeport|Portus Pontis Maior|Micel Brycgport
Green Bay|Sinus Viridis|Grēnbyht
Green River|Flumen Viride|Grēneēa
Greene|Viridis|Grēne
Greensboro|Burgus Viridis|Grēnesburg
Greenwich|Grenovicum|Grēnewīc
Grozny|Severa|
Guadalajara|Guadalaxara|Gwadalahara
Guam|Guama|
Guanajuato|Guanaxuatum|
Guangzhou|Cantonium|Cantun
Guatemala City|Urbs Guatimalensis|Gwatemalaceaster
Guayaquil|Guaiaquilum|
Guiyang|Queiyanga|
Gulfport|Portus Sinus|Sǣearmport
Göteborg|Gothoburgum|
Haiphong|Haiphongum|
Halifax|Halifaxia|Halifeax
Halmstad|Halmostadium|
Hamadan|Ecbatana|
Hamburg|Hamburgum|Hammaburg
Hamilton|Hamiltonia|Hameltūn
Hampton|Hamptonia|Hāmtūn
Hancock|Hancocium|Hancocc
Hangzhou|Hancheum|
Hanoi|Hanoia|Hanoi
Hanover|Hannovera|Hēanōfer
Harbin|Harbinia|
Hargeisa|Hargeysa|
Harrisburg|Harrisburgum|Harrisburg
Hartford|Hartfordia|Heorotford
Harwich|Harvicum|Herewīc
Hattiesburg|Hattiesburgum|Hattiganburg
Havana|Havana|Hafana
Helena|Helena|Elene
Helsinki|Helsingia|Helsingford
Henderson|Hendersonia|Hendersunu
Hereford|Herefordia|Hereford
Hialeah|Hialea|Hialea
Hilo|Hilum|Hila
Hiroshima|Hirosima|Hirosima
Ho Chi Minh City|Hochiminhopolis|Hociminceaster
Hobart|Hobartum|Hygebeorht
Hohhot|Hohhotum|
Holland|Hollandia|Holtland
Hollywood|Silva Aquifolia|Holenwudu
Hong Kong|Hongcongum|Hongcong
Honiara|Honiara|Honiara
Honolulu|Honolulum|Honolulu
Hot Springs|Aquae Calidae|Hāte Wyllas
Houston|Hustonia|Hūstūn
Huancayo|Huancaium|
Huntsville|Venatorum Villa|Huntatūn
Hyderabad|Hyderabadum|Hȳderburg
Iași|Iassium|
Idaho Falls|Cataractae Idahoenses|Idahowæterfeallas
Incheon|Incheonum|Inceon
Independence|Libertas|Selfdōm
Indianapolis|Indianapolis|Indeaburg
International Falls|Cataractae Internationales|Þēodgemǣre Wæterfeallas
Iowa City|Urbs Iovensis|Iowaceaster
Ipswich|Gippesvicum|Gipeswīc
Iquitos|Iquiti|Icitos
Irkutsk|Ircutia|
Iron Mountain|Mons Ferreus|Īsenbeorg
Irvine|Irvinia|Irfin
Irving|Irvingum|Irfing
Isfahan|Isfahanum|
Islamabad|Islamabada|Islamburg
Isle of Wight|Vectis|Wiht
Istanbul|Constantinopolis|Constantines Burg
Ithaca|Ithaca|Iþaca
Jackson|Iacsonia|Iacsunu
Jacksonville|Iacsonvilla|Iacsunatūn
Jaipur|Iaipura|
Jakarta|Iacarta|Iacarta
Jeddah|Gedda|
Jefferson|Ieffersonia|Ieffersunu
Jefferson City|Urbs Jeffersoniana|Geffersonesceaster
Jersey City|Urbs Caesareae|Iersīegceaster
Jerusalem|Hierosolyma|Hierusalem
Jinan|Cinanum|
Johannesburg|Ioannesburgum|Iōhannesburg
Joliet|Iolietum|Ioliet
Jonesboro|Burgus Ionesii|Iōhannesburg
Juba|Iuba|
Juneau|Iunellum|Iunea
Jönköping|Iunecopia|
Kabul|Cabura|Cabul
Kalamazoo|Calamazum|Calamasu
Kaliningrad|Regiomontium|Cyningesbeorg
Kandahar|Candaharia|Alexandria
Kansas City|Cansanopolis|Cansasceaster
Karachi|Karachium|Caraci
Kashgar|Casgarium|
Kathmandu|Catmandum|Catmandu
Kazan|Casanum|
Kemerovo|Cemerovia|Cemerofa
Kenosha|Cenosia|Cenosca
Kent|Cantium|Cent
Key West|Insula Ossium|Bānīeg
Khabarovsk|Fortunia|
Kharkiv|Charcovia|
Khartoum|Chartumum|Hartum
King George|Rex Georgius|Cyning Geōrius
King William|Rex Gulielmus|Cyning Willelm
King and Queen|Rex et Regina|Cyning and Cwēn
Kings|Reges|Cyningas
Kingston|Regiopolis|Cyningestūn
Klamath Falls|Cataractae Clamathenses|Clamaþwæterfeallas
Knoxville|Cnoxvilla|Cnocctūn
Kochi|Cochinum|
Kolkata|Calcutta|Calcutta
Konya|Iconium|
Kozhikode|Calicutium|
Kraków|Cracovia|Cracof
Krasnodar|Crasnodaria|
Krasnoyarsk|Crasnoiarium|
Kristianstad|Christianostadium|
Kuala Lumpur|Cuala Lumpuria|Cwala Lumpur
Kunming|Iunnania|
Kuwait City|Cuvaitum|
Kyiv|Kiovia|Cīef
Kyoto|Cyotum|Ciota
København|Hafnia|Cēapmannahæfen
La Crosse|Pedum|Crycc
La Paz|Pax|Sibb
Labrador City|Urbs Labratoriana|
Lac qui Parle|Lacus Loquens|Sprecende Mere
Lafayette|Fayettia|Fayette
Lagos|Lacupolis|Mereburg
Lahore|Lahorium|
Lake Charles|Lacus Caroli|Ceorles Mere
Lake City|Urbs Lacus|Mereceaster
Lake Havasu City|Urbs Lacus Havasu|
Lake and Peninsula|Lacus et Paeninsula|Mere and Healfīeg
Lancaster|Lancastria|Loncaster
Lansing|Lansinga|Lansing
Laramie|Laramia|Laramig
Laredo|Laredum|Lareda
Las Cruces|Cruces|Rōda
Las Palmas|Palmae Canariae|
Las Vegas|Prata|Mǣdwa
Lawrence|Laurentius|Lawrentius
Le Havre|Portus Gratiae|Hæfen
Lebanon|Libanus|Libanus
Lee|Leium|Lēah
Leeds|Ledesia|Loidis
Leicester|Ratae|Ligoraceaster
Leon|Legio|Leon
Lewis and Clark|Ludovicus et Clericus|Hlūdwīg and Cleric
Lexington|Lexingtonia|Leaxingatūn
León|Legio|Leon
Libertador General San Martín|Liberator Dux Sanctus Martinus|Ālīesend Heretoga Sanct Martīn
Liberty|Libertas|Frēodōm
Libreville|Liberopolis|Frēotūn
Lima|Lima|Lima
Limestone|Calx|Limstān
Lincoln|Lindum|Lindcylene
Linköping|Lincopia|
Lisbon|Olisipo|Olisipo
Little Rock|Petricula|Lȳtel Stān
Liverpool|Liverpolium|Lifrepōl
Livingston|Livingstonia|Lēofingestūn
Ljubljana|Labacum|
Lomé|Lome|
London|Londinium|Lunden
Long Beach|Litus Longum|Langstrand
Los Alamos|Populi|Popelas
Los Angeles|Angelopolis|Engla Burg
Louisville|Ludovicopolis|Hlūdwīgestūn
Lowell|Lovellum|Lowel
Lower Connecticut River Valley|Vallis Connecticutae Inferior|Niþera Connecticutdenu
Lower Connecticut River Valley Planning Region|Regio Vallis Connecticutae Inferioris|Niþera Connecticutdenu Land
Luanda|Luanda|
Lubbock|Lubbocum|Lubboc
Lucknow|Lucnovia|
Luleå|Lula|
Luxembourg|Luxemburgum|Lȳtelburg
Lviv|Leopolis|
Lynchburg|Lynchburgum|Hlincburg
Lyon|Lugdunum|Lugdun
Maceió|Maceio|
Macon|Matisco|Mæcon
Madison|Madisonia|Madisunu
Madrid|Matritum|Madrid
Magadan|Magadanum|
Makkah|Mecca|Mecca
Malmö|Malmogia|
Managua|Managua|
Manama|Manama|
Manaus|Manaus|
Manchester|Mancunium|Mamecēaster
Manhattan|Manhattania|Manhattan
Manila|Manila|Manila
Maracaibo|Maracaibum|Maracaiba
Maricopa|Maricopa|Maricopa
Marion|Marion|Marion
Marrakesh|Marrochium|Marrocesc
Marseille|Massilia|Mæssilia
Mashhad|Mexatum|
Matamoros|Matamora|Matamoros
McAllen|Macallenum|Macallen
Medellín|Medellium|Medellin
Medicine Hat|Petasus Medicus|Lǣcehæt
Medina|Medina|Medina
Mekele|Mecella|
Melbourne|Melburnia|Mylenburna
Memphis|Memphis|Memfis
Merida|Emerita|Emerita
Mesa|Mensa|Bēodbeorg
Metairie|Medietaria|Healfhām
Mexicali|Mexicalia|Mexicali
Mexico|Mexicum|Mexica
Mexico City|Mexicopolis|Mexicaceaster
Miami|Miamia|Miami
Miami Beach|Litus Miamiense|Miamistrand
Miami-Dade|Miamia-Dadia|Miami-Dade
Middlesex|Middelsexia|Middelseaxe
Milan|Mediolanum|Mægelan
Milton|Miltonia|Middeltūn
Milwaukee|Milvauchia|Milwauce
Minneapolis|Minneapolis|Minneburg
Minot|Minotum|Minot
Minsk|Minscum|
Mobile|Mobilia|Mobil
Modesto|Modestum|Gemetfæst
Mogadishu|Mogadiscium|
Mombasa|Mombasa|
Monroe|Monroia|Monro
Monrovia|Monrovia|
Mont-Laurier|Mons Laurerii|
Monterey|Mons Regis|Cyningesbeorg
Monterrey|Mons Regis|Cyningesbeorg
Montevideo|Mons Videus|Muntgesihþ
Montgomery|Mons Gomerici|Muntgumerig
Montpelier|Mons Pessulanus|Muntpelier
Montreal|Mons Regius|Cynemunt
Montréal|Mons Regius|Cynemunt
Moose Jaw|Maxilla Alcis|Elhes Ceafl
Moreno Valley|Vallis Fusca|Brūndenu
Moresby|Moresbia|Mōrbȳ
Moscow|Moscua|Moscwa
Mosul|Mausilium|
Mumbai|Mumbaia|Mumbai
Munich|Monacum|Munucas
Murmansk|Murmania|Murmansc
Muscat|Mascatum|
Myrtle Beach|Litus Myrteum|Wīrstrand
Mérida|Emerita|Emerita
N'Djamena|Ndjamena|
Nagasaki|Nagasacum|Nagasaci
Nagoya|Nagoia|Nagoia
Nairobi|Nairobia|
Nampula|Nampula|
Nanchang|Nancianum|
Nanjing|Nanchinum|Nancing
Nanning|Nanninga|
Nantes|Portus Namnetum|Namnet
Napa|Napa|Napa
Naples|Neapolis|Neapolis
Nashville|Nashvilla|Æsctūn
Natal|Natalis|Gēol
National City|Urbs Nationalis|Þēodceaster
New Bedford|Bedfordia Nova|Nīwe Bedanford
New Castle|Novum Castellum|Nīwcastel
New Delhi|Dellium Novum|Nīwe Dellig
New Glasgow|Glascua Nova|Nīwe Glesgu
New Haven|Novus Portus|Nīwe Hæfen
New Iberia|Nova Iberia|Nīwe Ibēria
New London|Novum Londinium|Nīwe Lundenwīc
New Orleans|Nova Aurelia|Nīwe Orlēan
New York|Novum Eboracum|Nīwe Eoforwīc
Newark|Novarcum|Nīweweorc
Newcastle|Novum Castellum|Nīwcastel
Newport News|Nuntii Portus Novi|Nīweport Spell
Niagara Falls|Cataractae Niagarae|Niagara Wæterfeallas
Nice|Nicaea|Nicēa
Nicosia|Leucosia|
Nizhny Novgorod|Novogardia Inferior|Niþera Nīweburg
Nizhny Tagil|Tagil Inferior|
Nome|Nomen|Nama
Norfolk|Norfolcia|Norþfolc
Norilsk|Norilium|
North Bay|Sinus Septentrionalis|Norþbyht
North Las Vegas|Prata Septentrionalia|Norþ Mǣdwa
North Little Rock|Petricula Septentrionalis|Norþ Lȳtel Stān
Northampton|Northamptonia|Norþhāmtūn
Northeastern Connecticut|Connecticuta Septentrio-Orientalis|Norþēast Connecticut
Northumberland|Northumbria|Norþhymbraland
Northwest Arctic|Arcticum Septentrio-Occidentale|Norþwest Īsland
Northwest Hills|Colles Septentrio-Occidentales|Norþwest Hyllas
Northwest Hills Planning Region|Regio Collium Septentrio-Occidentalium|Norþwest Hylla Land
Norton|Villa Septentrionalis|Norþtūn
Norwich|Nordovicum|Norþwīc
Nottingham|Nottinghamia|Snotingahām
Novokuznetsk|Novocusnecum|
Novosibirsk|Novosibiria|Nīwsibirsc
Nur-Sultan|Astana|Astana
Oak Ridge|Iugum Quercuum|Āchrycg
Oakland|Quercupolis|Ācland
Oaxaca|Guaxaca|
Oceanside|Ora Oceani|Gārsecgsīde
Odessa|Odessus|
Okhotsk|Ochotium|
Oklahoma City|Oclahomapolis|Oclahomaceaster
Olympia|Olympia|Olimpia
Omaha|Omaha|Omaha
Omsk|Omium|
Oran|Oranum|
Orange|Aurantia|Geolurēad
Orenburg|Orenburgum|
Orlando|Orlandum|Hrōþland
Osaka|Osaca|Osaca
Oslo|Osloa|Ōslēah
Ostrava|Ostravia|
Ottawa|Ottavia|Ottawa
Ouagadougou|Uagadugu|
Overland Park|Hortus Transterranus|Oferland Pearroc
Owen Sound|Fretum Oveni|Ōwenes Sund
Owensboro|Burgus Oveni|Ōwenesburg
Oxford|Oxonia|Oxenaford
Pacific|Pacificum|Sibsum
Paducah|Paduca|Paduca
Pago Pago|Pagopagum|Pagopago
Palermo|Panormus|Panormus
Palestine|Palaestina|Palestina
Palm Beach|Litus Palmarum|Palmstrand
Palm Coast|Ora Palmarum|Palmstæþ
Palm Springs|Fontes Palmarum|Palmwyllas
Palo Alto|Arbor Alta|Hēabēam
Panama City|Urbs Panamensis|Panamaceaster
Paris|Lutetia|Paris
Parma|Parma|
Pasadena|Pasadena|Pasadena
Patna|Patna|
Pavlodar|Paulodorum|
Pembroke|Pembrochia|
Pend Oreille|Inauris|Ēarhring
Pensacola|Pensacola|Pensacola
Penza|Pensa|
Peoria|Peoria|Peoria
Perm|Permia|
Perry|Perria|Pirige
Perth|Perthia|Perþ
Peru|Peruvia|Peru
Petrozavodsk|Petri Fabrica|
Philadelphia|Philadelphia|Brōþorlufu
Philadelphia County|Comitatus Philadelphiae|Brōþorlufu Hundred
Phnom Penh|Phnompenha|Penhbeorg
Phoenix|Phoenix|Fenix
Piedras Negras|Saxa Nigra|Blæce Stānas
Pike|Piceum|Pīc
Pine Bluff|Pinea Rupes|Pīnclif
Pittsburgh|Pittsburgum|Pyttesburg
Piura|Piura|
Plano|Planum|Efenland
Plattsburgh|Plattsburgum|Plattesburg
Plymouth|Plymuthum|Plȳmmūþa
Podgorica|Birziminium|
Polk|Polcium|Polc
Poplar Bluff|Populea Rupes|Popelclif
Port Arthur|Portus Arturi|Arþures Hȳþ
Port Charlotte|Portus Carolottae|Ceorlotan Hȳþ
Port Elizabeth|Portus Elisabethae|Elisabethes Hȳþ
Port Harcourt|Portus Harcurtensis|
Port Louis|Portus Ludovici|
Port Moresby|Portus Moresbiensis|
Port St. Lucie|Portus Sanctae Luciae|Sancte Lūcian Hȳþ
Port-Gentil|Portus Gentilis|
Port-au-Prince|Portus Principis|Æþelinges Port
Port-of-Spain|Portus Hispaniae|Ispānia Hȳþ
Portland|Portlandia|Portland
Porto|Portus Cale|Port
Porto Alegre|Portus Laetus|Blīþe Port
Porto Velho|Portus Vetus|Ealdport
Porto-Novo|Portus Novus|
Portsmouth|Portus Ostium|Portesmūþa
Powell River|Flumen Povellianum|Powelles Ēa
Poznań|Posnania|
Prague|Praga|Prag
Praia|Praia|
Presidencia Roque Saenz Pena|Praeses Rochus Saenius Pena|Foresittend Roccus Saens Pena
Preston|Presbyterorum Villa|Prēostatūn
Pretoria|Praetoria|Pretoria
Prince Albert|Princeps Albertus|Æþeling Æþelbeorht
Prince Edward|Princeps Eduardus|Æþeling Ēadweard
Prince George|Princeps Georgius|Æþeling Geōrius
Prince George's|Principis Georgii|Æþelinges Geōrges
Prince Rupert|Princeps Rupertus|Æþeling Hrōdbeorht
Prince William|Princeps Gulielmus|Æþeling Willelm
Prince of Wales-Hyder|Princeps Cambriae et Hyder|Weala Æþeling and Hyder
Pristina|Pristina|
Providence|Providentia|Forescēawung
Provo|Provum|Profa
Prudhoe Bay|Sinus Superbus|Prȳdbyht
Pskov|Pscovia|
Puebla|Puebla|Folcburg
Puerto Ayacucho|Portus Ayacuquensis|
Punta Arenas|Promunturium Harenosum|Sandnæss
Pusan|Pusanum|Busan
Pyongyang|Pionianga|Piongiang
Quebec|Quebecum|Cwebec
Quebec City|Quebecum|Cwebec
Queen Anne's|Reginae Annae|Cwēne Annan
Queens|Reginae|Cwēne
Querétaro|Queretarum|
Quincy|Quinciacum|Cwinsig
Quito|Quitum|Cita
Québec|Quebecum|Cwebec
Rabat|Rabatum|Rabat
Racine|Radix|Wyrttruma
Raleigh|Raleia|Rǣgelēah
Rapid City|Urbs Rapida|Swiftceaster
Reading|Readingum|Rēadingas
Recife|Scopulus|Stānclif
Red Deer|Cervus Ruber|Rēad Hēorot
Redding|Reddingum|Rēading
Regina|Regina|Cwēn
Reno|Renum|Rena
Reykjavík|Reykiavica|Rēcwīc
Richmond|Richmondia|Rīcemunt
Richmond Hill|Collis Richmondiae|Rīcemunt Hyll
Riga|Riga|
Rio Branco|Flumen Album|Hwītēa
Rio de Janeiro|Flumen Ianuarium|Gēolēa
Riverside|Ripa Fluminis|Ēastæþ
Riviere-du-Loup|Flumen Lupi|Wulfes Ēa
Riyadh|Riadum|Riad
Roanoke|Roanoca|Roanoc
Rochester|Durobrivae|Hrofesceaster
Rock Hill|Collis Saxeus|Stānhyll
Rock Island|Insula Saxea|Stānīeg
Rockford|Vadum Saxosum|Stānford
Rocky Mount|Mons Saxosus|Stānig Beorg
Rogers|Rogeri|Hrōþgāres
Rome|Roma|Rōm
Rosario|Rosarium|Rōsegeard
Rotterdam|Roterodamum|Rotterdamm
Ryazan|Resania|
Río Gallegos|Rivus Gallaecus|
Sacramento|Sacramentum|Hāligdōm
Saint Ann's Bay|Sinus Sanctae Annae|Sancte Annan Byht
Saint Petersburg|Petropolis|Sanct Petres Burg
Saint-Georges|Fanum Sancti Georgii|Sanct Geōrius
Salem|Salem|Salem
Salinas|Salinae|Sealtærn
Salisbury|Sarisburia|Searobyrig
Salt Lake|Lacus Salsus|Sealtmere
Salt Lake City|Urbs Lacus Salsi|Sealtmereceaster
Salta|Salta|
Salvador|Salvator|Hǣlend
Samara|Samara|
Samarkand|Maracanda|
San Antonio|Sanctus Antonius|Sanct Antōnius
San Bernardino|Sanctus Bernardinus|Sanct Beornheardin
San Diego|Sanctus Didacus|Sanct Didac
San Francisco|Sanctus Franciscus|Sanct Francisc
San Joaquin|Sanctus Ioachim|Sanct Ioachim
San Jose|Sanctus Iosephus|Sanct Iosep
San Juan|Sanctus Ioannes|Sanct Iōhannes
San Juan Bautista|Sanctus Ioannes Baptista|Sanct Iōhannes Fulluhtere
San Luis Obispo|Sanctus Ludovicus Episcopus|Sanct Hlūdwīg Bisceop
San Mateo|Sanctus Matthaeus|Sanct Mathēus
San Salvador|Sanctus Salvator|Hālig Hǣlend
Sanaa|Sanaa|
Santa Ana|Sancta Anna|Sancte Anne
Santa Barbara|Sancta Barbara|Sancte Barbare
Santa Catarina|Sancta Catharina|Sancte Caterine
Santa Clara|Sancta Clara|Sancte Clāre
Santa Clarita|Sancta Clarula|Sancte Lȳtel Clāre
Santa Cruz|Sancta Crux|Hālig Rōd
Santa Fe|Sancta Fides|Hālig Gelēafa
Santa Maria|Sancta Maria|Sancte Marīe
Santa Monica|Sancta Monica|Sancte Monice
Santa Rosa|Sancta Rosa|Sancte Rōse
Santiago|Sanctus Iacobus|Sanct Iācob
Santiago de Cuba|Sanctus Iacobus Cubae|Sanct Iācob on Cuban
Santo Domingo|Sanctus Dominicus|Sanct Dominic
Sapporo|Sapporum|Sappora
Sarajevo|Seraium|
Sarasota|Sarasota|Sarasota
Saratoga Springs|Fontes Saratogenses|Saratogawyllas
Saratov|Saratovia|
Saskatoon|Saskatunum|Sascatūn
Sault Ste. Marie|Saltus Sanctae Mariae|Sancte Marīan Hlȳp
Savannah|Savanna|Safanna
Schenectady|Schenectadia|Scenectadig
Scotland|Scotia|Scotland
Scottsdale|Vallis Scoti|Scottesdæl
Scranton|Scrantonia|Scrantūn
Seattle|Seattlum|Seattel
Seoul|Sevolum|Seowol
Sept-Iles|Septem Insulae|Seofon Īega
Sevastopol|Sebastopolis|
Seville|Hispalis|Ispalis
Shanghai|Sciamhaevum|Scanghai
Shelby|Selbia|Scelfbȳ
Sheridan|Sheridania|Sceridan
Sherman|Shermania|Scēarmann
Shiraz|Sirasium|
Shreveport|Portus Shrevii|Scīrgerēfan Port
Singapore|Singapura|Singapur
Sioux City|Urbs Siouxia|Siuxceaster
Sioux Falls|Cataractae Siouxiae|Siux Wæterfeallas
Sitka|Sitca|Sitca
Skopje|Scupi|
Smolensk|Smolenscum|
Sochi|Sotzium|
Sofia|Serdica|Serdica
Somerset|Somersetia|Sumorsǣte
Sonoma|Sonoma|Sonoma
Sousse|Susa|
South Bend|Flexus Australis|Sūþbyge
South Central Connecticut|Connecticuta Australis Media|Sūþmiddel Connecticut
South Portland|Portlandia Australis|Sūþ Portland
Southampton|Southamptonia|Sūþhāmtūn
Southeast Fairbanks|Ripae Pulchrae Austro-Orientales|Sūþēast Fægerōfras
Southeastern Connecticut|Connecticuta Austro-Orientalis|Sūþēast Connecticut
Sparta|Sparta|Sparta
Spokane|Spocanum|Spocan
Spring Hill|Collis Fontis|Wyllhyll
Springfield|Campifons|Wyllfeld
St.  Petersburg|Petropolis|Sanct Petres Burg
St. John the Baptist|Fanum Sancti Ioannis Baptistae|Sanct Iōhannes Fulluhtere
St. John's|Fanum Sancti Ioannis|Sanct Iōhannes
St. Louis|Fanum Sancti Ludovici|Sanct Hlūdwīg
St. Paul|Fanum Sancti Pauli|Sanct Pāwel
St. Petersburg|Petropolis|Sanct Petres Burg
St.-Jerome|Fanum Sancti Hieronymi|Sanct Hieronimus
Stamford|Stamfordia|Stānford
State College|Collegium Publicum|Folcscōl
Staten Island|Insula Ordinum|Statenīeg
Stavropol|Stauropolis|
Stillwater|Aqua Tranquilla|Stillwæter
Stockholm|Holmia|Stoccholm
Stockton|Stoctonia|Stocctūn
Stratford|Vadum Stratae|Strǣtford
Sucre|Sucria|Sucre
Suez|Suesia|
Suffolk|Suffolcia|Sūþfolc
Sundsvall|Sundsvallia|
Surabaya|Surabaya|
Surat|Surata|
Surrey|Surria|Sūþrīgē
Sussex|Sussexia|Sūþseaxe
Sutton|Villa Australis|Sūþtūn
Suva|Suva|Sufa
Suzhou|Sucheum|
Swift Current|Rapidus Fluxus|Swift Strēam
Sydney|Sydneia|Sīdanīeg
Syracuse|Syracusae|Syracusas
Székesfehérvár|Alba Regia|Cynehwītburg
São Paulo|Sanctus Paulus|Sanct Pāwel
São Tomé|Urbs Sancti Thomae|
Tabriz|Tauris|
Tacoma|Tacoma|Tacoma
Taipei|Taipeia|Taipei
Taiyuan|Taiyuenum|
Tallahassee|Tallahassia|Tallahassig
Tallinn|Tallinna|
Tampa|Tampa|Tampa
Tampere|Tammerforsia|
Tampico|Tampicum|
Tashkent|Taskentum|Stānburg
Tbilisi|Tiphlis|
Tegucigalpa|Tegucigalpa|
Tehran|Teheranum|Teheran
Tel Aviv|Collis Veris|Lencten Hyll
Tempe|Tempe|Tempe
Terre Haute|Terra Alta|Hēahland
Texarkana|Texarcana|Texarcana
Texas City|Urbs Texiana|Texasceaster
The Hague|Haga Comitis|Se Haga
Thessaloniki|Thessalonica|
Thiruvananthapuram|Trivandrum|
Thunder Bay|Sinus Tonitrui|Þunorbyht
Tianjin|Tiencinum|Tiencin
Tijuana|Tiiuana|Tihwana
Timbuktu|Tombutum|
Tirana|Tyrana|
Tlaxcala|Tlaxcala|
Tobolsk|Tobolium|
Tokyo|Tocium|Tocia
Toledo|Toletum|Toleda
Tomsk|Tomium|
Topeka|Topeca|Topeca
Toronto|Torontum|Toronta
Torreon|Turris Magna|Miceltorr
Townsville|Tounsopolis|Tūnestūn
Traverse City|Urbs Transversa|
Trenton|Trentonia|Treontantūn
Trinidad|Trinitas|Þrīnes
Tripoli|Tripolis|Þrēoburg
Trois Rivieres|Trifluvium|Þrēo Ēa
Trois-Rivières|Trifluvium|Þrēo Ēa
Trondheim|Nidrosia|
Troy|Troia|Troia
Tucson|Tucsonium|Tucson
Tucumán|Tucumana|
Tulsa|Tulsa|Tulsa
Tunis|Tunes|Tunis
Turin|Augusta Taurinorum|Turin
Tuscaloosa|Tuscalusa|Tuscalusa
Tver|Tueria|
Twin Falls|Cataractae Geminae|Twinwæterfeallas
Tyumen|Tumenum|
Ufa|Ufa|
Ulaanbaatar|Ulanbatoria|Rēad Hæleþ
Ulan-Ude|Udinium|
Ulyanovsk|Simbirium|
Union|Unio|Ānnes
Uppsala|Upsalia|
Utica|Utica|Utica
Utrecht|Traiectum ad Rhenum|Uttreht
Vaasa|Vaasa|
Val d'Or|Vallis Aurea|Goldendene
Valdivia|Valdivia|
Valencia|Valentia|Falentia
Valletta|Valetta|
Valparaíso|Vallis Paradisi|
Vancouver|Vancuverium|Fancūfer
Venice|Venetiae|Fenetia
Ventura|Ventura|Tōweard
Veracruz|Vera Crux|Sōþe Rōd
Vero Beach|Litus Veronense|
Victoria|Victoria|Sige
Vienna|Vindobona|Wien
Vientiane|Vientiana|
Vilnius|Vilna|
Virginia Beach|Litus Virginiense|Fǣmnlandes Strand
Vitória|Victoria|Sige
Vladivostok|Dominus Orientis|Ēastwealdend
Volgograd|Volgopolis|Folgaburg
Vologda|Vologda|
Voronezh|Voronegia|
Waco|Vacum|Waca
Warren|Varennia|Hwerfel
Warsaw|Varsovia|Warsaw
Warwick|Varvicum|Wǣrincwīc
Washington|Vasingtonia|Wassingatūn
Washington,  D.C.|Vasingtonia Columbiana|Wassingatūn
Washington, D.C.|Vasingtonia Columbiana|Wassingatūn
Waterbury|Burgus Aquae|Wæterburg
Wayne|Vainia|Wægn
Wellington|Vellingtonia|Weolingatūn
West Bend|Flexus Occidentalis|Westbyge
West Palm Beach|Litus Palmarum Occidentale|West Palmstrand
Westchester|Castra Occidentalia|Westceaster
Western Connecticut|Connecticuta Occidentalis|West Connecticut
Westmoreland|Vestmaria|Westmōringaland
Weston|Villa Occidentalis|Westtūn
Whitehorse|Equus Albus|Hwīt Hors
Wichita|Vichita|Wiccita
Wichita Falls|Cataractae Vichitenses|Wiccitawæterfeallas
Williams Lake|Lacus Gulielmi|Willelmes Mere
Wilmington|Vilmingtonia|Wilhelmingatūn
Wilson|Vilsonia|Willsunu
Winchester|Venta|Wintanceaster
Windsor|Vindesorium|Windlesōra
Winnipeg|Vinnipega|Winnipeg
Winston-Salem|Vinstonia Salemensis|Winestūn-Salem
Winter Haven|Portus Hibernus|Winterhæfen
Worcester|Vigornia|Wigoraceaster
Worthington|Vorthingtonia|Weorþingatūn
Wuhan|Uhanum|Wuhan
Xian|Siganum|Sian
Xuzhou|Siucheum|
Yakima|Iacima|Iacima
Yakutsk|Iacutia|
Yangon|Rangunum|Rangun
Yaoundé|Yaunde|
Yarmouth|Iarmuthum|Gernemūþa
Yaroslavl|Iaroslavia|
Yazd|Iasd|
Yekaterinburg|Catharinopolis|Caterinanburg
Yellowknife|Culter Flavus|Geolu Seax
Yerevan|Erivanum|
Yonkers|Domicellus|Geong Hearra
York|Eboracum|Eoforwīc
Yosemite|Iosemitum|Iosemita
Yuma|Iuma|Iuma
Zacatecas|Zacatecae|
Zagreb|Zagrabia|Agram
Zamboanga|Zamboanga|
Zhytomyr|Zitomiria|
Zurich|Turicum|Turic
Zürich|Turicum|Turic
İzmir|Smyrna|
Ōsaka|Osaca|Osaca`;

/** Words that names are made of: English|Latin noun, genitive, gender (m f n, p for plurals)|Latin adjective|Old English. */
export const WORDS = `
powder|Pulvis,Pulveris,m||dūst
fort|Arx,Arcis,f||fæsten
southeast||Austro-orientalis|sūþēast
southwest||Austro-occidentalis|sūþwest
northeast||Septentrio-orientalis|norþēast
northwest||Septentrio-occidentalis|norþwest
lake|Lacus,Lacus,m||mere
lakes|Lacus,Lacuum,mp||meras
river|Flumen,Fluminis,n||ēa
rivers|Flumina,Fluminum,np||ēa
creek|Rivus,Rivi,m||brōc
brook|Rivus,Rivi,m||brōc
branch|Ramus,Rami,m||telga
spring|Fons,Fontis,m||wyll
springs|Fontes,Fontium,mp||wyllas
well|Puteus,Putei,m||wyll
wells|Putei,Puteorum,mp||wyllas
fall|Cataracta,Cataractae,f||feall
falls|Cataractae,Cataractarum,fp||wæterfeallas
rapids|Cataractae,Cataractarum,fp||strēamas
bay|Sinus,Sinus,m||byht
gulf|Sinus,Sinus,m||sǣearm
ocean|Oceanus,Oceani,m||gārsecg
sea|Mare,Maris,n|Marinus|sǣ
beach|Litus,Litoris,n||strand
shore|Ora,Orae,f||stæþ
coast|Ora,Orae,f||rima
island|Insula,Insulae,f||īeg
isle|Insula,Insulae,f||īeg
islands|Insulae,Insularum,fp||īega
point|Promunturium,Promunturii,n||næss
cape|Promunturium,Promunturii,n||næss
port|Portus,Portus,m||port
haven|Portus,Portus,m||hæfen
harbor|Portus,Portus,m||hȳþ
harbour|Portus,Portus,m||hȳþ
mount|Mons,Montis,m||beorg
mont|Mons,Montis,m||munt
mountain|Mons,Montis,m|Montanus|beorg
mountains|Montes,Montium,mp||beorgas
hill|Collis,Collis,m||hyll
hills|Colles,Collium,mp||hyllas
ridge|Iugum,Iugi,n||hrycg
crest|Iugum,Iugi,n||camb
bluff|Rupes,Rupis,f||clif
bluffs|Rupes,Rupium,fp||clifu
cliff|Rupes,Rupis,f||clif
cliffs|Rupes,Rupium,fp||clifu
rock|Saxum,Saxi,n|Saxosus|stān
rocks|Saxa,Saxorum,np||stānas
stone|Saxum,Saxi,n|Saxeus|stān
rocky||Saxosus|stānig
valley|Vallis,Vallis,f||denu
vale|Vallis,Vallis,f||dæl
dale|Vallis,Vallis,f||dæl
glen|Vallis,Vallis,f||denu
canyon|Fauces,Faucium,fp||clofa
gap|Fauces,Faucium,fp||geat
pass|Transitus,Transitus,m||pæþ
prairie|Campus,Campi,m||feld
plain|Campus,Campi,m||feld
plains|Campi,Camporum,mp||feldas
field|Campus,Campi,m||feld
fields|Campi,Camporum,mp||feldas
meadow|Pratum,Prati,n||mǣd
meadows|Prata,Pratorum,np||mǣdwa
forest|Silva,Silvae,f|Silvester|weald
wood|Silva,Silvae,f|Silvester|wudu
woods|Silvae,Silvarum,fp||wuda
grove|Lucus,Luci,m||grāf
garden|Hortus,Horti,m||wyrtgeard
gardens|Horti,Hortorum,mp||wyrtgeardas
park|Hortus,Horti,m||pearroc
orchard|Pomarium,Pomarii,n||orceard
desert|Desertum,Deserti,n||wēsten
marsh|Palus,Paludis,f||mersc
sand|Harena,Harenae,f|Harenosus|sand
sands|Harenae,Harenarum,fp||sandas
sandy||Harenosus|sandig
land|Terra,Terrae,f||land
side|Ripa,Ripae,f||sīde
bank|Ripa,Ripae,f||ōfer
banks|Ripae,Riparum,fp||ōfras
ford|Vadum,Vadi,n||ford
bridge|Pons,Pontis,m||brycg
mouth|Ostium,Ostii,n||mūþa
head|Caput,Capitis,n||hēafod
bend|Flexus,Flexus,m||byge
fork|Furca,Furcae,f||forca
forks|Furcae,Furcarum,fp||forcan
view|Prospectus,Prospectus,m||gesihþ
heights|Culmina,Culminum,np||hēanessa
summit|Cacumen,Cacuminis,n||cnæpp
water|Aqua,Aquae,f|Aquaticus|wæter
waters|Aquae,Aquarum,fp||wæteru
city|Urbs,Urbis,f||ceaster
town|Oppidum,Oppidi,n||tūn
ville|Villa,Villae,f||tūn
ton|Villa,Villae,f||tūn
village|Vicus,Vici,m||þorp
burg|Burgus,Burgi,m||burg
burgh|Burgus,Burgi,m||burg
boro|Burgus,Burgi,m||burg
borough|Burgus,Burgi,m||burg
bury|Burgus,Burgi,m||burg
castle|Castellum,Castelli,n||castel
church|Ecclesia,Ecclesiae,f||cirice
mill|Mola,Molae,f||mylen
mills|Molae,Molarum,fp||mylna
gate|Porta,Portae,f||geat
house|Domus,Domus,f||hūs
hall|Aula,Aulae,f||heall
home|Domus,Domus,f||hām
ham|Villa,Villae,f||hām
market|Forum,Fori,n||cēapstōw
tower|Turris,Turris,f||torr
cross|Crux,Crucis,f||rōd
station|Statio,Stationis,f||stede
stead|Sedes,Sedis,f||stede
worth|Praedium,Praedii,n||worþ
hurst|Silva,Silvae,f||hyrst
center|Medium,Medii,n|Medius|middel
central||Medius|middel
north||Septentrionalis|norþ
south||Australis|sūþ
east||Orientalis|ēast
west||Occidentalis|west
new||Novus|nīwe
old||Vetus|eald
young||Iuvenis|geong
live||Vivus|cwic
door|Ianua,Ianuae,f||duru
lamb|Agnus,Agni,m|Agninus|lamb
temple|Templum,Templi,n||tempel
pope|Papa,Papae,m||pāpa
miller|Molinarius,Molinarii,m||mylenweard
potter|Figulus,Figuli,m||crocwyrhta
big||Magnus|micel
great||Magnus|micel
grand||Magnus|micel
little||Parvus|lȳtel
small||Parvus|lȳtel
high||Altus|hēah
low||Humilis|niþer
upper||Superior|ufera
lower||Inferior|niþera
long||Longus|lang
broad||Latus|brād
deep||Profundus|dēop
red||Ruber|rēad
white||Albus|hwīt
black||Niger|blæc
green||Viridis|grēne
blue||Caeruleus|hǣwen
yellow||Flavus|geolu
brown||Fuscus|brūn
gray||Canus|grǣg
grey||Canus|grǣg
gold|Aurum,Auri,n|Aureus|gold
golden||Aureus|gylden
silver|Argentum,Argenti,n|Argenteus|seolfor
iron|Ferrum,Ferri,n|Ferreus|īsen
copper|Cuprum,Cupri,n|Cupreus|coper
coal|Carbo,Carbonis,m|Carbonarius|col
salt|Sal,Salis,m|Salsus|sealt
clear||Clarus|hlūtor
bright||Clarus|beorht
fair||Pulcher|fæger
pleasant||Amoenus|wynsum
still||Tranquillus|stille
sweet||Dulcis|swēte
cold||Frigidus|ceald
warm||Calidus|wearm
hot||Calidus|hāt
dry||Siccus|drȳge
rich||Opulentus|rīce
royal||Regius|cyne
holy||Sanctus|hālig
good||Bonus|gōd
happy||Felix|gesǣlig
free||Liber|frēo
middle||Medius|middel
mid||Medius|middel
broken||Fractus|brocen
round||Rotundus|sinewealt
oak|Quercus,Quercus,f|Querneus|āc
oaks|Quercus,Quercuum,fp||āc
pine|Pinus,Pini,f|Pineus|pīn
pines|Pini,Pinorum,fp||pīnas
cedar|Cedrus,Cedri,f|Cedrinus|cēder
maple|Acer,Aceris,n|Acernus|mapuldor
elm|Ulmus,Ulmi,f|Ulmeus|elm
ash|Fraxinus,Fraxini,f|Fraxineus|æsc
birch|Betula,Betulae,f|Betullinus|beorc
beech|Fagus,Fagi,f|Fagineus|bēce
willow|Salix,Salicis,f|Salignus|welig
walnut|Iuglans,Iuglandis,f||wealhhnutu
hazel|Corylus,Coryli,f|Colurnus|hæsel
tree|Arbor,Arboris,f||trēow
apple|Malum,Mali,n||æppel
cherry|Cerasus,Cerasi,f|Cerasinus|ciris
peach|Persicum,Persici,n||persoc
plum|Prunum,Pruni,n||plūme
rose|Rosa,Rosae,f|Roseus|rōse
holly|Aquifolium,Aquifolii,n|Aquifolius|holen
laurel|Laurus,Lauri,f|Laureus|lāwer
ivy|Hedera,Hederae,f||īfig
fern|Filix,Filicis,f||fearn
palm|Palma,Palmae,f|Palmaris|palm
palms|Palmae,Palmarum,fp||palmas
olive|Oliva,Olivae,f|Oleaginus|ele
poplar|Populus,Populi,f|Populeus|popel
cypress|Cupressus,Cupressi,f|Cupresseus|cypres
cotton|Gossypium,Gossypii,n|Gossypinus|cotun
wheat|Triticum,Tritici,n|Triticeus|hwǣte
corn|Frumentum,Frumenti,n|Frumentarius|corn
grass|Gramen,Graminis,n|Gramineus|gærs
clover|Trifolium,Trifolii,n||clǣfre
flower|Flos,Floris,m|Floridus|blōstm
wolf|Lupus,Lupi,m|Lupinus|wulf
bear|Ursus,Ursi,m|Ursinus|bera
fox|Vulpes,Vulpis,f|Vulpinus|fox
deer|Cervus,Cervi,m|Cervinus|dēor
buck|Cervus,Cervi,m||bucc
elk|Alces,Alcis,f||eolh
moose|Alces,Alcis,f||eolh
beaver|Castor,Castoris,m||beofor
bison|Bison,Bisontis,m||wesend
buffalo|Bubalus,Bubali,m||wesend
horse|Equus,Equi,m|Equinus|hors
bull|Taurus,Tauri,m|Taurinus|fearr
ox|Bos,Bovis,m|Bovinus|oxa
eagle|Aquila,Aquilae,f|Aquilinus|earn
hawk|Accipiter,Accipitris,m||hafoc
swan|Cygnus,Cygni,m|Cygneus|swan
crane|Grus,Gruis,f||cran
raven|Corvus,Corvi,m|Corvinus|hræfn
crow|Cornix,Cornicis,f||crāwe
dove|Columba,Columbae,f|Columbinus|culfre
goose|Anser,Anseris,m||gōs
duck|Anas,Anatis,f||ened
fish|Piscis,Piscis,m|Piscarius|fisc
salmon|Salmo,Salmonis,m||leax
trout|Tructa,Tructae,f||truht
snake|Serpens,Serpentis,m|Serpentinus|nǣdre
bee|Apis,Apis,f||bēo
lion|Leo,Leonis,m|Leoninus|lēo
sun|Sol,Solis,m|Solaris|sunne
moon|Luna,Lunae,f|Lunaris|mōna
star|Stella,Stellae,f|Stellatus|steorra
wind|Ventus,Venti,m|Ventosus|wind
snow|Nix,Nivis,f|Nivosus|snāw
ice|Glacies,Glaciei,f|Glacialis|īs
thunder|Tonitrus,Tonitrus,m||þunor
winter|Hiems,Hiemis,f|Hibernus|winter
summer|Aestas,Aestatis,f|Aestivus|sumor
fire|Ignis,Ignis,m|Igneus|fȳr
smoke|Fumus,Fumi,m|Fumosus|smīc
king|Rex,Regis,m|Regius|cyning
queen|Regina,Reginae,f||cwēn
prince|Princeps,Principis,m||æþeling
duke|Dux,Ducis,m||heretoga
earl|Comes,Comitis,m||eorl
bishop|Episcopus,Episcopi,m||bisceop
monk|Monachus,Monachi,m||munuc
hunter|Venator,Venatoris,m||hunta
fisher|Piscator,Piscatoris,m||fiscere
smith|Faber,Fabri,m||smiþ
baker|Pistor,Pistoris,m||bæcere
shepherd|Pastor,Pastoris,m||scēaphyrde
marshall|Marescalcus,Marescalci,m||mearhscealc
mason|Caementarius,Caementarii,m||stānwyrhta
freedom|Libertas,Libertatis,f||frēodōm
hope|Spes,Spei,f||hopa
peace|Pax,Pacis,f||sibb
harmony|Concordia,Concordiae,f||geþwǣrnes
unity|Unitas,Unitatis,f||ānnes
victory|Victoria,Victoriae,f||sige
justice|Iustitia,Iustitiae,f||rihtwīsnes
battle|Proelium,Proelii,n||gūþ
council|Concilium,Concilii,n||gemōt
paradise|Paradisus,Paradisi,m||neorxnawang
heaven|Caelum,Caeli,n||heofon
angel|Angelus,Angeli,m||engel
treasure|Thesaurus,Thesauri,m||hord
diamond|Adamas,Adamantis,m|Adamantinus|adamant
pearl|Margarita,Margaritae,f||meregrot
crystal|Crystallum,Crystalli,n|Crystallinus|cristalla
marble|Marmor,Marmoris,n|Marmoreus|marmanstān
clay|Argilla,Argillae,f|Argillaceus|clǣg
flint|Silex,Silicis,m||flint
arrow|Sagitta,Sagittae,f||arwe
bow|Arcus,Arcus,m||boga
ship|Navis,Navis,f||scip
bell|Campana,Campanae,f||belle
crown|Corona,Coronae,f||cynehelm
honey|Mel,Mellis,n|Mellitus|hunig
vineyard|Vinea,Vineae,f||wīngeard
sugar|Saccharum,Sacchari,n||hunigsealt`;

/** Given names, saints among them: English and Spanish|Latin, genitive|Old English. */
export const PEOPLE = `
john,jean,juan|Ioannes,Ioannis|Iōhannes
james,santiago|Iacobus,Iacobi|Iācob
william,guillermo|Gulielmus,Gulielmi|Willelm
henry,enrique|Henricus,Henrici|Hēanrīc
charles,carlos|Carolus,Caroli|Ceorl
george,jorge|Georgius,Georgii|Geōrge
edward,eduardo|Eduardus,Eduardi|Ēadweard
robert,roberto|Robertus,Roberti|Hrōdbeorht
richard,ricardo|Ricardus,Ricardi|Rīcheard
thomas,tomas|Thomas,Thomae|Tōmas
louis,luis,lewis|Ludovicus,Ludovici|Hlūdwīg
frederick,frederic|Fridericus,Friderici|Friþurīc
albert,alberto|Albertus,Alberti|Æþelbeorht
alexander|Alexander,Alexandri|Alexander
andrew,andres,andre|Andreas,Andreae|Andrēas
anthony,antonio|Antonius,Antonii|Antōnius
arthur,arturo|Arturus,Arturi|Arþur
david|David,Davidis|Dafid
daniel|Daniel,Danielis|Daniel
edwin|Eduinus,Eduini|Ēadwine
edmund|Edmundus,Edmundi|Ēadmund
francis,francisco|Franciscus,Francisci|Francisc
geoffrey,jeffrey|Galfridus,Galfridi|Godfriþ
harold|Haroldus,Haroldi|Hereweald
hugh,hugo|Hugo,Hugonis|Hūg
joseph,jose,josef|Iosephus,Iosephi|Iosep
lawrence,lorenzo|Laurentius,Laurentii|Lawrentius
margaret,margarita|Margarita,Margaritae|Margareta
martin,martinho|Martinus,Martini|Martīn
matthew,mateo,mathew|Matthaeus,Matthaei|Mathēus
michael,miguel|Michael,Michaelis|Mihhael
nicholas,nicolas|Nicolaus,Nicolai|Nicolaus
patrick,patricio|Patricius,Patricii|Patric
paul,pablo,paulo|Paulus,Pauli|Pāwel
peter,pedro|Petrus,Petri|Petrus
philip,felipe,phillips|Philippus,Philippi|Philippus
roger|Rogerus,Rogeri|Hrōþgār
samuel|Samuel,Samuelis|Samuel
stephen,esteban,steven|Stephanus,Stephani|Stephanus
walter|Gualterus,Gualteri|Wealdhere
anne,ann,anna,ana|Anna,Annae|Anne
catherine,catalina,catarina|Catharina,Catharinae|Caterine
charlotte|Carolotta,Carolottae|Ceorlotte
sarah|Sara,Sarae|Sarra
mary,maria|Maria,Mariae|Marīe
elizabeth,isabel|Elisabeth,Elisabethae|Elisabeþ
helen,elena,helena|Helena,Helenae|Elene
benjamin|Beniamin,Beniamini|Beniamin
isaac|Isaac,Isaaci|Isaac
jacob|Iacobus,Iacobi|Iācob
adam|Adamus,Adami|Ādam
simon|Simon,Simonis|Simon
mark,marcos,marco|Marcus,Marci|Marcus
luke,lucas|Lucas,Lucae|Lūcas
leonard|Leonardus,Leonardi|Lēonheard
bernard,bernardo|Bernardus,Bernardi|Beornheard
oliver|Oliverus,Oliveri|Oliuer
alfred,alfredo|Alfredus,Alfredi|Ælfrēd
clement,clemente|Clemens,Clementis|Clemens
vincent,vicente|Vincentius,Vincentii|Fincentius
gabriel|Gabriel,Gabrielis|Gabrihel
rafael,raphael|Raphael,Raphaelis|Raphahel
fernando,ferdinand|Ferdinandus,Ferdinandi|Ferdinand
cristobal,christopher|Christophorus,Christophori|Cristoforus
ramon,raymond|Raimundus,Raimundi|Regnmund
benito,benedict|Benedictus,Benedicti|Benedict
diego|Didacus,Didaci|Didac
domingo,dominic|Dominicus,Dominici|Dominic
ignacio,ignatius|Ignatius,Ignatii|Ignatius
isidro,isidore|Isidorus,Isidori|Isidorus
jacinto|Hyacinthus,Hyacinthi|Hyacinctus
joaquin|Ioachim,Ioachimi|Ioachim
leandro|Leander,Leandri|Leander
marino,marinus|Marinus,Marini|Marīnus
salvador|Salvator,Salvatoris|Hǣlend
angelo|Angelus,Angeli|Engel
german|Germanus,Germani|Germanus
bruno|Bruno,Brunonis|Brūn
gil|Aegidius,Aegidii|Egidius
barbara|Barbara,Barbarae|Barbare
clara|Clara,Clarae|Clāre
cruz|Crux,Crucis|Rōd
fe|Fides,Fidei|Gelēafa
lucia|Lucia,Luciae|Lūcie
marta|Martha,Marthae|Marþe
monica|Monica,Monicae|Monice
rita|Rita,Ritae|Rite
rosa|Rosa,Rosae|Rōse
teresa|Teresia,Teresiae|Terese`;

# The world beyond the 3.5 map: which countries are split into their states or provinces,
# what each place is called and how many people live there, and how each leans.
#
# Populations are recent censuses or official estimates, in thousands, rounded. Unsplit
# countries use Natural Earth's POP_EST. Leans are modelled for this game's parties (0.5 is
# even, higher leans to the party on the left), not real election results.

# country: (place level, county level, precinct level) in geoBoundaries gbOpen; "ne" = Natural Earth admin-1
SPLIT = {
    'DEU': (1, 3, 3), 'AUT': (1, 2, 3), 'BEL': (1, 2, 4), 'CHE': (1, 2, 3), 'ESP': (1, 2, 3), 'ITA': (2, 3, 4),
    'FRA': (1, 2, 3), 'POL': (1, 2, 3), 'NLD': (1, 2, 2), 'RUS': (1, 2, 2), 'CHN': (1, 2, 3), 'IND': (1, 2, 3),
    'PAK': (1, 2, 3), 'IDN': (1, 2, 2), 'MYS': (1, 2, 3), 'ARE': (1, 1, 1), 'AUS': (1, 2, 2), 'BRA': (1, 2, 2),
    'ARG': (1, 2, 2), 'NGA': (1, 2, 2), 'ETH': ('ne', 2, 3), 'ZAF': (1, 2, 3),
}

# country -> source name -> (id, English name, people in thousands, lean shift)
PLACES = {
    'DEU': {
        'Baden-Württemberg': ('DEBW', 'Baden-Württemberg', 11280, -0.03), 'Bayern': ('DEBY', 'Bavaria', 13370, -0.06),
        'Berlin': ('DEBE', 'Berlin', 3755, 0.08), 'Brandenburg': ('DEBB', 'Brandenburg', 2573, -0.04),
        'Bremen': ('DEHB', 'Bremen', 684, 0.07), 'Hamburg': ('DEHH', 'Hamburg', 1892, 0.07), 'Hessen': ('DEHE', 'Hesse', 6391, 0.0),
        'Mecklenburg-Vorpommern': ('DEMV', 'Mecklenburg-Vorpommern', 1628, -0.05), 'Niedersachsen': ('DENI', 'Lower Saxony', 8140, 0.01),
        'Nordrhein-Westfalen': ('DENW', 'North Rhine-Westphalia', 18139, 0.02), 'Rheinland-Pfalz': ('DERP', 'Rhineland-Palatinate', 4159, -0.02),
        'Saarland': ('DESL', 'Saarland', 993, 0.0), 'Sachsen': ('DESN', 'Saxony', 4086, -0.08), 'Sachsen-Anhalt': ('DEST', 'Saxony-Anhalt', 2187, -0.06),
        'Schleswig-Holstein': ('DESH', 'Schleswig-Holstein', 2953, 0.03), 'Thüringen': ('DETH', 'Thuringia', 2127, -0.07),
    },
    'AUT': {
        'Burgenland': ('ATBU', 'Burgenland', 301, 0.0), 'Kärnten': ('ATKA', 'Carinthia', 568, -0.04), 'Niederösterreich': ('ATNO', 'Lower Austria', 1718, -0.03),
        'Oberösterreich': ('ATOO', 'Upper Austria', 1522, -0.02), 'Salzburg': ('ATSA', 'Salzburg', 568, -0.02), 'Steiermark': ('ATST', 'Styria', 1269, -0.03),
        'Tirol': ('ATTI', 'Tyrol', 771, -0.05), 'Vorarlberg': ('ATVO', 'Vorarlberg', 406, -0.03), 'Wien': ('ATWI', 'Vienna', 1982, 0.1),
    },
    'BEL': {
        'Brussels Hoofdstedelijk': ('BEBR', 'Brussels', 1241, 0.08), 'Vlaams Gewest': ('BEVL', 'Flanders', 6774, -0.06),
        'Wallonne Gewest': ('BEWA', 'Wallonia', 3682, 0.07),
    },
    'CHE': {
        'Aargau': ('CHAG', 'Aargau', 711, -0.04), 'Appenzell Ausserrhoden': ('CHAR', 'Appenzell Ausserrhoden', 56, -0.05),
        'Appenzell Innerrhoden': ('CHAI', 'Appenzell Innerrhoden', 16, -0.1), 'Basel-Landschaft': ('CHBL', 'Basel-Landschaft', 295, 0.0),
        'Basel-Stadt': ('CHBS', 'Basel-Stadt', 197, 0.1), 'Bern': ('CHBE', 'Bern', 1052, 0.0), 'Fribourg': ('CHFR', 'Fribourg', 334, 0.0),
        'Genève': ('CHGE', 'Geneva', 512, 0.08), 'Glarus': ('CHGL', 'Glarus', 41, -0.06), 'Graubünden': ('CHGR', 'Grisons', 202, -0.02),
        'Jura': ('CHJU', 'Jura', 74, 0.05), 'Luzern': ('CHLU', 'Lucerne', 424, -0.04), 'Neuchâtel': ('CHNE', 'Neuchâtel', 177, 0.06),
        'Nidwalden': ('CHNW', 'Nidwalden', 44, -0.08), 'Obwalden': ('CHOW', 'Obwalden', 39, -0.08), 'Schaffhausen': ('CHSH', 'Schaffhausen', 84, -0.03),
        'Schwyz': ('CHSZ', 'Schwyz', 166, -0.09), 'Solothurn': ('CHSO', 'Solothurn', 280, -0.02), 'St. Gallen': ('CHSG', 'St. Gallen', 523, -0.04),
        'Thurgau': ('CHTG', 'Thurgau', 290, -0.06), 'Ticino': ('CHTI', 'Ticino', 354, -0.02), 'Uri': ('CHUR', 'Uri', 37, -0.07),
        'Valais': ('CHVS', 'Valais', 355, -0.04), 'Vaud': ('CHVD', 'Vaud', 826, 0.05), 'Zug': ('CHZG', 'Zug', 131, -0.05),
        'Zürich': ('CHZH', 'Zurich', 1579, 0.02),
    },
    'ESP': {
        'Andalucía': ('ESAN', 'Andalusia', 8500, -0.02), 'Aragón': ('ESAR', 'Aragon', 1330, -0.02), 'Canarias': ('ESCN', 'Canary Islands', 2200, 0.02),
        'Cantabria': ('ESCB', 'Cantabria', 585, -0.04), 'Castilla y León': ('ESCL', 'Castile and León', 2380, -0.06),
        'Castilla-La Mancha': ('ESCM', 'Castilla–La Mancha', 2050, -0.05), 'Cataluña/Catalunya': ('ESCT', 'Catalonia', 7760, 0.08),
        'Ciudad Autónoma de Ceuta': ('ESCE', 'Ceuta', 83, -0.08), 'Ciudad Autónoma de Melilla': ('ESML', 'Melilla', 85, -0.08),
        'Comunidad Foral de Navarra': ('ESNC', 'Navarre', 665, 0.03), 'Comunidad de Madrid': ('ESMD', 'Madrid', 6750, -0.04),
        'Comunitat Valenciana': ('ESVC', 'Valencia', 5100, -0.02), 'Extremadura': ('ESEX', 'Extremadura', 1055, -0.01),
        'Galicia': ('ESGA', 'Galicia', 2690, -0.04), 'Illes Balears': ('ESIB', 'Balearic Islands', 1180, -0.02), 'La Rioja': ('ESRI', 'La Rioja', 320, -0.05),
        'País Vasco/Euskadi': ('ESPV', 'Basque Country', 2210, 0.06), 'Principado de Asturias': ('ESAS', 'Asturias', 1010, 0.04),
        'Región de Murcia': ('ESMC', 'Murcia', 1530, -0.08),
    },
    'ITA': {
        'Abruzzo': ('ITAB', 'Abruzzo', 1270, -0.02), 'Basilicata': ('ITBA', 'Basilicata', 540, 0.0), 'Calabria': ('ITCL', 'Calabria', 1855, -0.02),
        'Campania': ('ITCP', 'Campania', 5590, 0.02), 'Emilia-Romagna': ('ITER', 'Emilia-Romagna', 4425, 0.05),
        'Friuli Venezia Giulia': ('ITFV', 'Friuli-Venezia Giulia', 1195, -0.04), 'Lazio': ('ITLZ', 'Lazio', 5715, 0.0),
        'Liguria': ('ITLG', 'Liguria', 1510, 0.02), 'Lombardia': ('ITLM', 'Lombardy', 9950, -0.03), 'Marche': ('ITMR', 'Marche', 1490, -0.01),
        'Molise': ('ITML', 'Molise', 290, -0.02), 'Piemonte': ('ITPM', 'Piedmont', 4250, -0.01), 'Puglia': ('ITPU', 'Apulia', 3910, 0.0),
        'Sardegna': ('ITSD', 'Sardinia', 1575, 0.02), 'Sicilia': ('ITSC', 'Sicily', 4800, -0.03), 'Toscana': ('ITTC', 'Tuscany', 3660, 0.06),
        'Trentino-Alto Adige': ('ITTN', 'Trentino-South Tyrol', 1077, 0.0), 'Umbria': ('ITUM', 'Umbria', 860, 0.02),
        "Valle d'Aosta": ('ITVD', 'Aosta Valley', 123, 0.0), 'Veneto': ('ITVN', 'Veneto', 4850, -0.06),
    },
    'FRA': {
        'Auvergne-Rhône-Alpes': ('FRAR', 'Auvergne-Rhône-Alpes', 8100, -0.01), 'Bourgogne-Franche-Comté': ('FRBF', 'Bourgogne-Franche-Comté', 2800, -0.02),
        'Bretagne': ('FRBR', 'Brittany', 3400, 0.04), 'Centre-Val de Loire': ('FRCV', 'Centre-Val de Loire', 2570, -0.02), 'Corse': ('FRCO', 'Corsica', 345, -0.04),
        'Grand Est': ('FRGE', 'Grand Est', 5560, -0.04), 'Hauts-de-France': ('FRHF', 'Hauts-de-France', 6000, -0.05), 'Normandie': ('FRNO', 'Normandy', 3330, -0.01),
        'Nouvelle-Aquitaine': ('FRNA', 'Nouvelle-Aquitaine', 6050, 0.02), 'Occitanie': ('FROC', 'Occitania', 6020, 0.02),
        'Pays de la Loire': ('FRPL', 'Pays de la Loire', 3870, 0.01), "Provence-Alpes-Côte d'Azur": ('FRPA', "Provence-Alpes-Côte d'Azur", 5100, -0.07),
        'Île-de-France': ('FRIF', 'Île-de-France', 12300, 0.06),
    },
    'POL': {
        'Greater Poland Voivodeship': ('PLWP', 'Greater Poland', 3490, 0.04), 'Kuyavian-Pomeranian Voivodeship': ('PLKP', 'Kuyavia-Pomerania', 2050, 0.02),
        'Lesser Poland Voivodeship': ('PLMA', 'Lesser Poland', 3410, -0.03), 'Lower Silesian Voivodeship': ('PLDS', 'Lower Silesia', 2890, 0.04),
        'Lublin Voivodeship': ('PLLU', 'Lublin', 2080, -0.07), 'Lubusz Voivodeship': ('PLLB', 'Lubusz', 980, 0.04),
        'Masovian Voivodeship': ('PLMZ', 'Masovia', 5510, 0.04), 'Opole Voivodeship': ('PLOP', 'Opole', 960, 0.03),
        'Podlaskie Voivodeship': ('PLPD', 'Podlaskie', 1160, -0.06), 'Pomeranian Voivodeship': ('PLPM', 'Pomerania', 2350, 0.05),
        'Silesian Voivodeship': ('PLSL', 'Silesia', 4370, 0.03), 'Subcarpathian Voivodeship': ('PLPK', 'Subcarpathia', 2100, -0.09),
        'Warmian-Masurian Voivodeship': ('PLWN', 'Warmia-Masuria', 1400, 0.02), 'West Pomeranian Voivodeship': ('PLZP', 'West Pomerania', 1680, 0.05),
        'Łódź Voivodeship': ('PLLD', 'Łódź', 2410, -0.01), 'Świętokrzyskie Voivodeship': ('PLSK', 'Świętokrzyskie', 1210, -0.06),
    },
    'NLD': {
        'Drenthe': ('NLDR', 'Drenthe', 495, -0.01), 'Flevoland': ('NLFL', 'Flevoland', 430, -0.04), 'Fryslân': ('NLFR', 'Friesland', 655, 0.0),
        'Gelderland': ('NLGE', 'Gelderland', 2110, -0.01), 'Groningen': ('NLGR', 'Groningen', 590, 0.03), 'Limburg': ('NLLI', 'Limburg', 1120, -0.04),
        'Noord-Brabant': ('NLNB', 'North Brabant', 2600, -0.02), 'Noord-Holland': ('NLNH', 'North Holland', 2950, 0.04),
        'Overijssel': ('NLOV', 'Overijssel', 1170, -0.03), 'Utrecht': ('NLUT', 'Utrecht', 1380, 0.04), 'Zeeland': ('NLZE', 'Zeeland', 390, -0.05),
        'Zuid-Holland': ('NLZH', 'South Holland', 3800, 0.0),
    },
    'RUS': {
        'Adygea': ('RUAD', 'Adygea', 497, 0), 'Altai Krai': ('RUAL', 'Altai Krai', 2163, 0), 'Altai Republic': ('RUAR', 'Altai Republic', 221, 0),
        'Amur Oblast': ('RUAM', 'Amur', 772, 0), 'Arkhangelsk Oblast': ('RUAK', 'Arkhangelsk', 1051, 0), 'Astrakhan Oblast': ('RUAS', 'Astrakhan', 960, 0),
        'Bashkortostan': ('RUBA', 'Bashkortostan', 4064, -0.02), 'Belgorod Oblast': ('RUBE', 'Belgorod', 1540, 0), 'Bryansk Oblast': ('RUBR', 'Bryansk', 1169, 0),
        'Buryatia': ('RUBU', 'Buryatia', 978, 0), 'Chechnya': ('RUCE', 'Chechnya', 1511, -0.15), 'Chelyabinsk Oblast': ('RUCH', 'Chelyabinsk', 3432, 0),
        'Chukotka Autonomous Okrug': ('RUCK', 'Chukotka', 50, 0), 'Chuvashia': ('RUCU', 'Chuvashia', 1186, 0), 'Dagestan': ('RUDA', 'Dagestan', 3182, -0.12),
        'Ingushetia': ('RUIN', 'Ingushetia', 509, -0.1), 'Irkutsk Oblast': ('RUIR', 'Irkutsk', 2370, 0.01), 'Ivanovo Oblast': ('RUIV', 'Ivanovo', 997, 0),
        'Jewish Autonomous Oblast': ('RUYE', 'Jewish Autonomous Oblast', 150, 0), 'Kabardino-Balkaria': ('RUKB', 'Kabardino-Balkaria', 905, -0.08),
        'Kaliningrad': ('RUKG', 'Kaliningrad', 1027, 0.02), 'Kalmykia': ('RUKL', 'Kalmykia', 268, 0), 'Kaluga Oblast': ('RUKA', 'Kaluga', 1069, 0),
        'Kamchatka Krai': ('RUKM', 'Kamchatka', 291, 0.01), 'Karachay-Cherkessia': ('RUKC', 'Karachay-Cherkessia', 469, -0.08),
        'Kemerovo Oblast': ('RUKE', 'Kemerovo', 2600, -0.02), 'Khabarovsk Krai': ('RUKH', 'Khabarovsk', 1292, 0.02), 'Khakassia': ('RUKK', 'Khakassia', 532, 0),
        'Khanty-Mansiysk Autonomous Okrug – Ugra': ('RUKY', 'Khanty-Mansi', 1712, -0.02), 'Kirov Oblast': ('RUKI', 'Kirov', 1153, 0),
        'Komi Republic': ('RUKO', 'Komi', 813, 0.01), 'Kostroma Oblast': ('RUKS', 'Kostroma', 580, 0), 'Krasnodar Krai': ('RUKD', 'Krasnodar', 5838, -0.02),
        'Krasnoyarsk Krai': ('RUKR', 'Krasnoyarsk', 2856, 0.01), 'Kurgan Oblast': ('RUKN', 'Kurgan', 776, 0), 'Kursk Oblast': ('RUKU', 'Kursk', 1082, 0),
        'Leningrad oblast': ('RULE', 'Leningrad Oblast', 2000, 0.02), 'Lipetsk Oblast': ('RULI', 'Lipetsk', 1143, 0), 'Magadan Oblast': ('RUMA', 'Magadan', 136, 0.01),
        'Mari El': ('RUME', 'Mari El', 677, 0), 'Moscow': ('RUMO', 'Moscow', 13010, 0.06), 'Moscow Oblast': ('RUMS', 'Moscow Oblast', 8524, 0.03),
        'Murmansk Oblast': ('RUMU', 'Murmansk', 668, 0.02), 'Nenets Autonomous Okrug': ('RUNE', 'Nenets', 42, 0), 'Nizhny Novgorod Oblast': ('RUNZ', 'Nizhny Novgorod', 3120, 0),
        'North Ossetia–Alania': ('RUSE', 'North Ossetia–Alania', 687, -0.05), 'Novgorod Oblast': ('RUNG', 'Novgorod', 584, 0),
        'Novosibirsk Oblast': ('RUNS', 'Novosibirsk', 2798, 0.02), 'Omsk Oblast': ('RUOM', 'Omsk', 1858, 0.01), 'Orenburg Oblast': ('RUOR', 'Orenburg', 1863, 0),
        'Oryol Oblast': ('RUOL', 'Oryol', 714, 0), 'Penza Oblast': ('RUPE', 'Penza', 1266, -0.02), 'Perm Krai': ('RUPM', 'Perm', 2532, 0.01),
        'Primorsky Krai': ('RUPR', 'Primorsky', 1846, 0.02), 'Pskov Oblast': ('RUPS', 'Pskov', 599, 0), 'Republic of Karelia': ('RUKX', 'Karelia', 533, 0.02),
        'Republic of Mordovia': ('RUMR', 'Mordovia', 783, -0.04), 'Rostov Oblast': ('RURO', 'Rostov', 4200, -0.01), 'Ryazan Oblast': ('RURY', 'Ryazan', 1102, 0),
        'Saint Petersburg': ('RUSP', 'Saint Petersburg', 5600, 0.06), 'Sakha Republic': ('RUSA', 'Sakha', 995, 0.01), 'Sakhalin Oblast': ('RUSK', 'Sakhalin', 466, 0.01),
        'Samara Oblast': ('RUSM', 'Samara', 3172, 0.01), 'Saratov Oblast': ('RUSR', 'Saratov', 2442, -0.02), 'Smolensk Oblast': ('RUSL', 'Smolensk', 889, 0),
        'Stavropol Krai': ('RUST', 'Stavropol', 2908, -0.02), 'Sverdlovsk Oblast': ('RUSV', 'Sverdlovsk', 4268, 0.02), 'Tambov Oblast': ('RUTA', 'Tambov', 982, -0.02),
        'Tatarstan': ('RUTT', 'Tatarstan', 4004, -0.03), 'Tomsk Oblast': ('RUTO', 'Tomsk', 1062, 0.02), 'Tula Oblast': ('RUTU', 'Tula', 1501, 0),
        'Tuva': ('RUTY', 'Tuva', 337, -0.1), 'Tver Oblast': ('RUTV', 'Tver', 1230, 0), 'Tyumen Oblast': ('RUTN', 'Tyumen', 1601, -0.01),
        'Udmurtia': ('RUUD', 'Udmurtia', 1452, 0), 'Ulyanovsk Oblast': ('RUUL', 'Ulyanovsk', 1196, 0), 'Vladimir Oblast': ('RUVL', 'Vladimir', 1348, 0),
        'Volgograd Oblast': ('RUVG', 'Volgograd', 2500, -0.01), 'Vologda Oblast': ('RUVO', 'Vologda', 1142, 0), 'Voronezh Oblast': ('RUVR', 'Voronezh', 2306, 0),
        'Yamalo-Nenets Autonomous Okrug': ('RUYA', 'Yamalo-Nenets', 511, -0.02), 'Yaroslavl Oblast': ('RUYR', 'Yaroslavl', 1209, 0.01),
        'Zabaykalsky Krai': ('RUZA', 'Zabaykalsky', 1004, 0),
    },
    'CHN': {
        'Anhui Province': ('CNAH', 'Anhui', 61027, 0), 'Beijing Municipality': ('CNBJ', 'Beijing', 21893, 0.03), 'Chongqing Municipality': ('CNCQ', 'Chongqing', 32054, 0),
        'Fujian Province': ('CNFJ', 'Fujian', 41540, 0), 'Gansu Province': ('CNGS', 'Gansu', 25019, -0.02), 'Guangxi Zhuang Autonomous Region': ('CNGX', 'Guangxi', 50127, 0),
        'Guangzhou Province': ('CNGD', 'Guangdong', 126013, 0.02), 'Guizhou Province': ('CNGZ', 'Guizhou', 38562, 0), 'Hainan Province': ('CNHI', 'Hainan', 10081, 0),
        'Hebei Province': ('CNHE', 'Hebei', 74610, -0.01), 'Heilongjiang Province': ('CNHL', 'Heilongjiang', 31851, 0), 'Henan Province': ('CNHA', 'Henan', 99366, -0.01),
        'Hong Kong Special Administrative Region': ('CNHK', 'Hong Kong', 7474, 0.08), 'Hubei Province': ('CNHB', 'Hubei', 57752, 0),
        'Hunan Province': ('CNHN', 'Hunan', 66444, 0), 'Inner Mongolia Autonomous Region': ('CNNM', 'Inner Mongolia', 24049, 0),
        'Jiangsu Province': ('CNJS', 'Jiangsu', 84748, 0.01), 'Jiangxi Province': ('CNJX', 'Jiangxi', 45188, 0), 'Jilin Province': ('CNJL', 'Jilin', 24074, 0),
        'Liaoning Province': ('CNLN', 'Liaoning', 42591, 0), 'Macau Special Administrative Region': ('CNMO', 'Macau', 683, 0.03),
        'Ningxia Ningxia Hui Autonomous Region': ('CNNX', 'Ningxia', 7202, -0.02), 'Qinghai Province': ('CNQH', 'Qinghai', 5923, -0.02),
        'Shaanxi Province': ('CNSN', 'Shaanxi', 39528, 0), 'Shandong Province': ('CNSD', 'Shandong', 101527, -0.01), 'Shanghai Municipality': ('CNSH', 'Shanghai', 24870, 0.04),
        'Shanxi Province': ('CNSX', 'Shanxi', 34915, 0), 'Sichuan Province': ('CNSC', 'Sichuan', 83675, 0), 'Tianjin Municipality': ('CNTJ', 'Tianjin', 13866, 0.01),
        'Tibet Autonomous Region': ('CNXZ', 'Tibet', 3648, -0.03), 'Xinjiang Uyghur Autonomous Region': ('CNXJ', 'Xinjiang', 25852, -0.03),
        'Yunnan Province': ('CNYN', 'Yunnan', 47209, 0), 'Zhejiang Province': ('CNZJ', 'Zhejiang', 64567, 0.02),
    },
    'IND': {
        'Andaman & Nicobar': ('INAN', 'Andaman and Nicobar Islands', 400, 0), 'Andhra Pradesh': ('INAP', 'Andhra Pradesh', 53000, 0.02),
        'Arunachal Pradesh': ('INAR', 'Arunachal Pradesh', 1570, -0.03), 'Assam': ('INAS', 'Assam', 35600, -0.03), 'Bihar': ('INBR', 'Bihar', 127000, -0.02),
        'Chandigarh': ('INCH', 'Chandigarh', 1200, 0.02), 'Chhattisgarh': ('INCT', 'Chhattisgarh', 30000, -0.03),
        'Dadra and Nagar Haveli and Daman and Diu': ('INDH', 'Dadra and Nagar Haveli and Daman and Diu', 600, -0.04), 'Delhi': ('INDL', 'Delhi', 21000, 0.03),
        'Goa': ('INGA', 'Goa', 1600, 0.0), 'Gujarat': ('INGJ', 'Gujarat', 71500, -0.08), 'Haryana': ('INHR', 'Haryana', 30000, -0.04),
        'Himachal Pradesh': ('INHP', 'Himachal Pradesh', 7500, -0.02), 'Jammu & Kashmir': ('INJK', 'Jammu and Kashmir', 13600, 0.03),
        'Jharkhand': ('INJH', 'Jharkhand', 39500, 0.01), 'Karnataka': ('INKA', 'Karnataka', 67500, 0.02), 'Kerala': ('INKL', 'Kerala', 35700, 0.1),
        'Ladakh': ('INLA', 'Ladakh', 300, 0), 'Lakshadweep': ('INLD', 'Lakshadweep', 68, 0.03), 'Madhya Pradesh': ('INMP', 'Madhya Pradesh', 86000, -0.06),
        'Maharashtra': ('INMH', 'Maharashtra', 126000, -0.01), 'Manipur': ('INMN', 'Manipur', 3200, 0), 'Meghalaya': ('INML', 'Meghalaya', 3300, 0.03),
        'Mizoram': ('INMZ', 'Mizoram', 1250, 0.03), 'Nagaland': ('INNL', 'Nagaland', 2200, 0.02), 'Odisha': ('INOR', 'Odisha', 46300, -0.01),
        'Puducherry': ('INPY', 'Puducherry', 1650, 0.05), 'Punjab': ('INPB', 'Punjab', 30500, 0.03), 'Rajasthan': ('INRJ', 'Rajasthan', 81000, -0.04),
        'Sikkim': ('INSK', 'Sikkim', 690, 0.0), 'Tamil Nadu': ('INTN', 'Tamil Nadu', 77000, 0.08), 'Telangana': ('INTG', 'Telangana', 38000, 0.03),
        'Tripura': ('INTR', 'Tripura', 4100, -0.01), 'Uttar Pradesh': ('INUP', 'Uttar Pradesh', 235000, -0.05), 'Uttarakhand': ('INUT', 'Uttarakhand', 11500, -0.05),
        'West Bengal': ('INWB', 'West Bengal', 99000, 0.05),
    },
    'PAK': {
        'Azad Kashmir': ('PKJK', 'Azad Kashmir', 4045, 0), 'Balochistan': ('PKBA', 'Balochistan', 14894, -0.02), 'Gilgit-Baltistan': ('PKGB', 'Gilgit-Baltistan', 1490, 0),
        'Islamabad Capital Territory': ('PKIS', 'Islamabad', 2363, 0.04), 'Khyber Pakhtunkhwa': ('PKKP', 'Khyber Pakhtunkhwa', 40856, -0.04),
        'Punjab': ('PKPB', 'Punjab', 127688, 0.0), 'Sindh': ('PKSD', 'Sindh', 55696, 0.06),
    },
    'IDN': {
        'Aceh': ('IDAC', 'Aceh', 5274, -0.1), 'Bali': ('IDBA', 'Bali', 4317, 0.06), 'Bangka-Belitung Islands': ('IDBB', 'Bangka Belitung', 1455, 0),
        'Banten': ('IDBT', 'Banten', 11905, -0.03), 'Bengkulu': ('IDBE', 'Bengkulu', 2010, -0.02), 'Central Java': ('IDJT', 'Central Java', 36516, 0.04),
        'Central Kalimantan': ('IDKT', 'Central Kalimantan', 2670, 0.01), 'Central Sulawesi': ('IDST', 'Central Sulawesi', 2986, 0),
        'East Java': ('IDJI', 'East Java', 40665, 0.02), 'East Kalimantan': ('IDKI', 'East Kalimantan', 3766, 0), 'East Nusa Tenggara': ('IDNT', 'East Nusa Tenggara', 5326, 0.05),
        'Gorontalo': ('IDGO', 'Gorontalo', 1171, -0.02), 'Jakarta Special Capital Region': ('IDJK', 'Jakarta', 10562, 0.02), 'Jambi': ('IDJA', 'Jambi', 3548, -0.02),
        'Lampung': ('IDLA', 'Lampung', 9008, 0), 'Maluku': ('IDMA', 'Maluku', 1848, 0.02), 'North Kalimantan': ('IDKU', 'North Kalimantan', 701, 0),
        'North Maluku': ('IDMU', 'North Maluku', 1282, -0.02), 'North Sulawesi': ('IDSA', 'North Sulawesi', 2622, 0.05), 'North Sumatra': ('IDSU', 'North Sumatra', 14799, 0.02),
        'Papua': ('IDPA', 'Papua', 4303, 0.04), 'Riau': ('IDRI', 'Riau', 6394, -0.04), 'Riau Islands': ('IDKR', 'Riau Islands', 2064, 0),
        'South Kalimantan': ('IDKS', 'South Kalimantan', 4073, -0.04), 'South Sulawesi': ('IDSN', 'South Sulawesi', 9073, -0.03), 'South Sumatra': ('IDSS', 'South Sumatra', 8467, -0.01),
        'Southeast Sulawesi': ('IDSG', 'Southeast Sulawesi', 2625, -0.02), 'Special Region of Yogyakarta': ('IDYO', 'Yogyakarta', 3668, 0.04),
        'West Java': ('IDJB', 'West Java', 48274, -0.04), 'West Kalimantan': ('IDKB', 'West Kalimantan', 5414, 0.02), 'West Nusa Tenggara': ('IDNB', 'West Nusa Tenggara', 5320, -0.04),
        'West Papua': ('IDPB', 'West Papua', 1134, 0.03), 'West Sulawesi': ('IDSR', 'West Sulawesi', 1419, -0.02), 'West Sumatra': ('IDSB', 'West Sumatra', 5534, -0.06),
    },
    'MYS': {
        'Johor': ('MYJH', 'Johor', 4009, -0.02), 'Kedah': ('MYKD', 'Kedah', 2131, -0.06), 'Kelantan': ('MYKN', 'Kelantan', 1792, -0.1),
        'Kuala Lumpur': ('MYKL', 'Kuala Lumpur', 1982, 0.06), 'Labuan': ('MYLA', 'Labuan', 95, 0), 'Malacca': ('MYML', 'Malacca', 998, 0),
        'Negeri Sembilan': ('MYNS', 'Negeri Sembilan', 1199, 0.02), 'Pahang': ('MYPH', 'Pahang', 1591, -0.04), 'Penang': ('MYPG', 'Penang', 1740, 0.08),
        'Perak': ('MYPK', 'Perak', 2496, 0.02), 'Perlis': ('MYPL', 'Perlis', 284, -0.06), 'Putrajaya': ('MYPJ', 'Putrajaya', 109, -0.02),
        'Sabah': ('MYSA', 'Sabah', 3418, 0), 'Sarawak': ('MYSK', 'Sarawak', 2453, 0), 'Selangor': ('MYSL', 'Selangor', 6994, 0.06),
        'Terengganu': ('MYTR', 'Terengganu', 1149, -0.1),
    },
    'ARE': {
        'Abu Dhabi': ('AEAZ', 'Abu Dhabi', 3790, 0), 'Ajman': ('AEAJ', 'Ajman', 500, 0), 'Dubai': ('AEDU', 'Dubai', 3550, 0.03),
        'Fujairah': ('AEFU', 'Fujairah', 260, -0.02), 'Ras al-Khaimah': ('AERK', 'Ras al-Khaimah', 400, -0.02), 'Sharjah': ('AESH', 'Sharjah', 1800, -0.02),
        'Umm al-Quwain': ('AEUQ', 'Umm al-Quwain', 80, 0),
    },
    'AUS': {
        'Australian Capital Territory': ('AUAC', 'Australian Capital Territory', 460, 0.1), 'New South Wales': ('AUNS', 'New South Wales', 8340, 0.0),
        'Northern Territory': ('AUNT', 'Northern Territory', 250, 0.0), 'Queensland': ('AUQL', 'Queensland', 5460, -0.04),
        'South Australia': ('AUSA', 'South Australia', 1850, 0.01), 'Tasmania': ('AUTS', 'Tasmania', 575, 0.03), 'Victoria': ('AUVI', 'Victoria', 6700, 0.04),
        'Western Australia': ('AUWA', 'Western Australia', 2880, -0.02),
    },
    'BRA': {
        'Acre': ('BRAC', 'Acre', 830, -0.08), 'Alagoas': ('BRAL', 'Alagoas', 3127, 0.06), 'Amapa': ('BRAP', 'Amapá', 733, 0.0), 'Amazonas': ('BRAM', 'Amazonas', 3941, 0.0),
        'Bahia': ('BRBA', 'Bahia', 14141, 0.1), 'Ceara': ('BRCE', 'Ceará', 8794, 0.1), 'Distrito Federal': ('BRDF', 'Federal District', 2817, -0.02),
        'Espirito Santo': ('BRES', 'Espírito Santo', 3833, -0.04), 'Goias': ('BRGO', 'Goiás', 7056, -0.06), 'Maranhao': ('BRMA', 'Maranhão', 6776, 0.1),
        'Mato Grosso': ('BRMT', 'Mato Grosso', 3658, -0.08), 'Mato Grosso do Sul': ('BRMS', 'Mato Grosso do Sul', 2757, -0.06), 'Minas Gerais': ('BRMG', 'Minas Gerais', 20539, 0.0),
        'Para': ('BRPA', 'Pará', 8121, 0.03), 'Paraiba': ('BRPB', 'Paraíba', 3974, 0.08), 'Parana': ('BRPR', 'Paraná', 11444, -0.07), 'Pernambuco': ('BRPE', 'Pernambuco', 9058, 0.1),
        'Piaui': ('BRPI', 'Piauí', 3271, 0.12), 'Rio Granda do Norte': ('BRRN', 'Rio Grande do Norte', 3302, 0.08), 'Rio Grande do Sul': ('BRRS', 'Rio Grande do Sul', 10882, -0.03),
        'Rio de Jeneiro': ('BRRJ', 'Rio de Janeiro', 16055, -0.03), 'Rondonia': ('BRRO', 'Rondônia', 1581, -0.09), 'Roraima': ('BRRR', 'Roraima', 636, -0.1),
        'Santa Catarina': ('BRSC', 'Santa Catarina', 7610, -0.1), 'Sao Paulo': ('BRSP', 'São Paulo', 44411, -0.03), 'Sergipe': ('BRSE', 'Sergipe', 2210, 0.06),
        'Tocantins': ('BRTO', 'Tocantins', 1511, 0.0),
    },
    'ARG': {
        'Buenos Aires': ('ARBA', 'Buenos Aires Province', 17523, 0.03), 'Catamarca': ('ARCT', 'Catamarca', 429, 0.03), 'Chaco': ('ARCC', 'Chaco', 1129, 0.04),
        'Chubut': ('ARCH', 'Chubut', 592, 0), 'Ciudad Autónoma de Buenos Aires': ('ARCA', 'Buenos Aires City', 3121, -0.02), 'Corrientes': ('ARCR', 'Corrientes', 1212, 0),
        'Córdoba': ('ARCB', 'Córdoba', 3840, -0.08), 'Entre Rios': ('ARER', 'Entre Ríos', 1426, -0.02), 'Formosa': ('ARFO', 'Formosa', 607, 0.06),
        'Jujuy': ('ARJU', 'Jujuy', 811, 0), 'La Pampa': ('ARLP', 'La Pampa', 361, 0), 'La Roja': ('ARLR', 'La Rioja', 383, 0.04), 'Mendoza': ('ARMZ', 'Mendoza', 2043, -0.05),
        'Misiones': ('ARMI', 'Misiones', 1280, 0), 'Neuquén': ('ARNQ', 'Neuquén', 710, -0.01), 'Río Negro': ('ARRN', 'Río Negro', 762, 0), 'Salta': ('ARSA', 'Salta', 1441, 0),
        'San Juan': ('ARSJ', 'San Juan', 822, 0), 'San Luis': ('ARSL', 'San Luis', 540, -0.03), 'Santa Cruz': ('ARSC', 'Santa Cruz', 333, 0.02),
        'Santa Fe': ('ARSF', 'Santa Fe', 3556, -0.02), 'Santiago del Estero': ('ARSE', 'Santiago del Estero', 1060, 0.08), 'Tierra del Fuego': ('ARTF', 'Tierra del Fuego', 185, 0.02),
        'Tucumán': ('ARTU', 'Tucumán', 1731, 0.03),
    },
    'NGA': {
        'Abia': ('NGAB', 'Abia', 4143, 0.1), 'Abuja Federal Capital Territory': ('NGFC', 'Federal Capital Territory', 3564, 0.02), 'Adamawa': ('NGAD', 'Adamawa', 4902, -0.02),
        'Akwa Ibom': ('NGAK', 'Akwa Ibom', 7720, 0.08), 'Anambra': ('NGAN', 'Anambra', 5953, 0.1), 'Bauchi': ('NGBA', 'Bauchi', 8308, -0.06), 'Bayelsa': ('NGBY', 'Bayelsa', 2537, 0.08),
        'Benue': ('NGBE', 'Benue', 6142, 0.02), 'Borno': ('NGBO', 'Borno', 6111, -0.08), 'Cross River': ('NGCR', 'Cross River', 4766, 0.08), 'Delta': ('NGDE', 'Delta', 6688, 0.08),
        'Ebonyi': ('NGEB', 'Ebonyi', 3242, 0.1), 'Edo': ('NGED', 'Edo', 4777, 0.06), 'Ekiti': ('NGEK', 'Ekiti', 3593, 0.02), 'Enugu': ('NGEN', 'Enugu', 4691, 0.1),
        'Gombe': ('NGGO', 'Gombe', 3960, -0.06), 'Imo': ('NGIM', 'Imo', 5460, 0.1), 'Jigawa': ('NGJI', 'Jigawa', 7499, -0.08), 'Kaduna': ('NGKD', 'Kaduna', 9032, -0.03),
        'Kano': ('NGKN', 'Kano', 15462, -0.08), 'Katsina': ('NGKT', 'Katsina', 10369, -0.08), 'Kebbi': ('NGKE', 'Kebbi', 5564, -0.08), 'Kogi': ('NGKO', 'Kogi', 4466, 0.0),
        'Kwara': ('NGKW', 'Kwara', 3551, -0.02), 'Lagos': ('NGLA', 'Lagos', 15946, 0.04), 'Nasarawa': ('NGNA', 'Nasarawa', 2887, 0.0), 'Niger': ('NGNI', 'Niger', 6784, -0.05),
        'Ogun': ('NGOG', 'Ogun', 6379, 0.03), 'Ondo': ('NGON', 'Ondo', 5316, 0.03), 'Osun': ('NGOS', 'Osun', 4706, 0.03), 'Oyo': ('NGOY', 'Oyo', 7841, 0.03),
        'Plateau': ('NGPL', 'Plateau', 4718, 0.04), 'Rivers': ('NGRI', 'Rivers', 7476, 0.08), 'Sokoto': ('NGSO', 'Sokoto', 6392, -0.1), 'Taraba': ('NGTA', 'Taraba', 3331, 0.0),
        'Yobe': ('NGYO', 'Yobe', 3649, -0.1), 'Zamfara': ('NGZA', 'Zamfara', 5317, -0.1),
    },
    'ETH': {
        'Addis Ababa': ('ETAA', 'Addis Ababa', 5228, 0.05), 'Afar': ('ETAF', 'Afar', 1890, -0.03), 'Amhara': ('ETAM', 'Amhara', 22500, 0.0),
        'Benshangul-Gumaz': ('ETBE', 'Benishangul-Gumuz', 1180, 0.0), 'Dire Dawa': ('ETDD', 'Dire Dawa', 520, 0.0), 'Gambela Peoples': ('ETGA', 'Gambela', 490, 0.0),
        'Harari People': ('ETHA', 'Harari', 280, 0.0), 'Oromiya': ('ETOR', 'Oromia', 39500, 0.0), 'Somali': ('ETSO', 'Somali', 6500, -0.05),
        'Southern Nations, Nationalities and Peoples': ('ETSN', 'Southern Nations, Nationalities, and Peoples', 21000, 0.02), 'Tigray': ('ETTI', 'Tigray', 5800, 0.02),
    },
    'ZAF': {
        'Eastern Cape': ('ZAEC', 'Eastern Cape', 7230, 0.08), 'Free State': ('ZAFS', 'Free State', 2964, 0.05), 'Gauteng': ('ZAGP', 'Gauteng', 15099, 0.0),
        'KwaZulu-Natal': ('ZAKZ', 'KwaZulu-Natal', 12424, -0.03), 'Limpopo': ('ZALP', 'Limpopo', 6573, 0.1), 'Mpumalanga': ('ZAMP', 'Mpumalanga', 5143, 0.06),
        'North West': ('ZANW', 'North West', 3804, 0.06), 'Nothern Cape': ('ZANC', 'Northern Cape', 1356, 0.0), 'Western Cape': ('ZAWC', 'Western Cape', 7434, -0.08),
    },
}

# French overseas regions: Natural Earth admin-1 name -> place
FR_OVERSEAS = {
    'Guadeloupe': ('FRGP', 'Guadeloupe', 384, 0.05), 'Martinique': ('FRMQ', 'Martinique', 360, 0.05), 'Guyane française': ('FRGF', 'French Guiana', 295, 0.05),
    'La Réunion': ('FRRE', 'Réunion', 870, 0.05), 'Mayotte': ('FRYT', 'Mayotte', 310, 0.0),
}

LEAN = {
    # Europe
    'ALB': .45, 'AND': .5, 'BLR': .35, 'BIH': .45, 'BGR': .42, 'HRV': .45, 'CYP': .5, 'CZE': .48, 'DNK': .66, 'EST': .55, 'FIN': .62,
    'GRC': .52, 'HUN': .4, 'LVA': .5, 'LIE': .42, 'LTU': .5, 'LUX': .62, 'MLT': .55, 'MDA': .48, 'MCO': .45, 'MNE': .48, 'MKD': .46,
    'NOR': .68, 'ROU': .44, 'SMR': .5, 'SRB': .42, 'SVK': .44, 'SVN': .55, 'SWE': .68, 'UKR': .5, 'XKX': .5, 'DEU': .6, 'FRA': .58,
    'ITA': .52, 'ESP': .58, 'POL': .45, 'NLD': .65, 'AUT': .55, 'CHE': .55, 'BEL': .6, 'PRT': .6, 'FRO': .55, 'GGY': .5, 'JEY': .5,
    'IMN': .5, 'GIB': .5, 'RUS': .35,
    # Asia
    'AFG': .2, 'ARM': .45, 'AZE': .35, 'BHR': .35, 'BGD': .4, 'BTN': .45, 'BRN': .35, 'KHM': .4, 'CHN': .45, 'GEO': .45, 'IND': .42,
    'IDN': .42, 'IRN': .3, 'IRQ': .32, 'ISR': .42, 'JOR': .35, 'KAZ': .4, 'KWT': .35, 'KGZ': .4, 'LAO': .45, 'LBN': .45, 'MYS': .4,
    'MDV': .4, 'MNG': .5, 'MMR': .45, 'NPL': .5, 'OMN': .3, 'PAK': .3, 'PSE': .4, 'QAT': .3, 'SAU': .25, 'SGP': .5, 'LKA': .45,
    'SYR': .35, 'TWN': .58, 'TJK': .38, 'THA': .48, 'TLS': .5, 'TUR': .4, 'TKM': .35, 'ARE': .35, 'UZB': .38, 'VNM': .45, 'YEM': .25,
    # Africa
    'DZA': .38, 'AGO': .45, 'BEN': .45, 'BWA': .5, 'BFA': .4, 'BDI': .4, 'CPV': .55, 'CMR': .42, 'CAF': .42, 'TCD': .38, 'COM': .42,
    'COD': .45, 'COG': .45, 'CIV': .45, 'DJI': .4, 'EGY': .35, 'GNQ': .4, 'ERI': .4, 'SWZ': .4, 'ETH': .42, 'GAB': .45, 'GMB': .45,
    'GHA': .5, 'GIN': .42, 'GNB': .45, 'KEN': .48, 'LSO': .5, 'LBR': .45, 'LBY': .32, 'MDG': .45, 'MWI': .48, 'MLI': .38, 'MRT': .32,
    'MUS': .55, 'MAR': .38, 'MOZ': .48, 'NAM': .55, 'NER': .35, 'NGA': .42, 'RWA': .45, 'STP': .5, 'SEN': .45, 'SYC': .5, 'SLE': .45,
    'SOM': .3, 'ZAF': .58, 'SSD': .4, 'SDN': .32, 'TZA': .45, 'TGO': .45, 'TUN': .45, 'UGA': .45, 'ZMB': .48, 'ZWE': .45, 'ESH': .4,
    # the Americas
    'ARG': .55, 'BOL': .55, 'BRA': .52, 'CHL': .55, 'COL': .5, 'ECU': .5, 'GUY': .5, 'PRY': .42, 'PER': .48, 'SUR': .52, 'URY': .6,
    'ABW': .5, 'CUW': .5, 'SXM': .5, 'MAF': .5, 'CYM': .45, 'TCA': .45, 'VGB': .5, 'AIA': .5, 'BMU': .5,
    # Oceania
    'AUS': .55, 'FJI': .48, 'KIR': .5, 'MHL': .5, 'FSM': .5, 'NRU': .45, 'NZL': .62, 'PLW': .5, 'PNG': .45, 'WSM': .45, 'SLB': .45,
    'TON': .45, 'TUV': .45, 'VUT': .5, 'NCL': .45, 'PYF': .5, 'COK': .5, 'WLF': .5,
}

# [urban %, college %, non-white %, 65+ %], by continent or subregion
DEMO = {
    'Europe': [75, 30, 10, 20], 'Africa': [45, 8, 98, 4], 'Asia': [52, 20, 95, 9], 'Eastern Asia': [65, 30, 99, 14],
    'Western Asia': [72, 22, 95, 6], 'Northern Africa': [60, 18, 95, 6], 'South America': [82, 20, 55, 10],
    'North America': [70, 18, 70, 9], 'Oceania': [75, 28, 30, 15], 'Australia and New Zealand': [86, 33, 25, 16],
}

# people relative to the 2020s, at each decade's census: 1930 1940 1950 1960 1990 2000 2010 2020 2030 (2000: the middle of 1990 and 2010)
GROW = {
    'Europe': [.72, .76, .78, .82, .95, .97, .99, 1, 1.0], 'Africa': [.12, .14, .17, .21, .47, .60, .77, 1, 1.25],
    'Asia': [.26, .29, .33, .39, .70, .80, .91, 1, 1.06], 'South America': [.17, .20, .25, .33, .67, .78, .91, 1, 1.06],
    'North America': [.2, .24, .29, .37, .7, .79, .9, 1, 1.06], 'Oceania': [.25, .28, .30, .38, .65, .76, .89, 1, 1.1],
    'Western Asia': [.13, .15, .18, .23, .53, .66, .83, 1, 1.15], 'Northern Africa': [.13, .15, .18, .23, .53, .66, .83, 1, 1.15],
}

# Natural Earth admin-0 pieces folded into another country (None: left off the map)
MERGE = {'CYN': 'CYP', 'SOL': 'SOM', 'CNM': 'CYP', 'ESB': 'CYP', 'WSB': 'CYP', 'KAS': 'IND', 'KAB': 'KAZ', 'VAT': 'ITA', 'ALD': 'FIN',
         'HKG': 'CHN', 'MAC': 'CHN', 'USG': None, 'BRT': None, 'ATA': None, 'SPI': None}
# already on the 3.5 map
EXISTING = set('USA CAN MEX BLZ GTM SLV HND NIC CRI PAN ATG BRB DMA GRD KNA LCA VCT TTO GBR IRL ISL VEN CUB KOR JPN PRK PHL GRL DOM HTI JAM BHS PRI VIR ASM GUM MNP UMI'.split())

# English names for unsplit countries where Natural Earth abbreviates
NAMES = {'BIH': 'Bosnia and Herzegovina', 'CAF': 'Central African Republic', 'COD': 'DR Congo', 'COG': 'Republic of the Congo',
         'DOM': 'Dominican Republic', 'GNQ': 'Equatorial Guinea', 'SSD': 'South Sudan', 'ESH': 'Western Sahara', 'CIV': "Côte d'Ivoire",
         'SWZ': 'Eswatini', 'MKD': 'North Macedonia', 'CZE': 'Czechia', 'FRO': 'Faroe Islands', 'VGB': 'British Virgin Islands',
         'CYM': 'Cayman Islands', 'TCA': 'Turks and Caicos Islands', 'SLB': 'Solomon Islands', 'MHL': 'Marshall Islands', 'COK': 'Cook Islands',
         'WLF': 'Wallis and Futuna', 'PYF': 'French Polynesia', 'NCL': 'New Caledonia', 'STP': 'São Tomé and Príncipe', 'PSE': 'Palestine',
         'MAF': 'Saint Martin', 'SXM': 'Sint Maarten', 'XKX': 'Kosovo', 'KOS': 'Kosovo', 'TLS': 'Timor-Leste', 'FSM': 'Micronesia',
         'LAO': 'Laos', 'PRK': 'North Korea', 'KOR': 'South Korea', 'SYR': 'Syria', 'IRN': 'Iran', 'RUS': 'Russia', 'VNM': 'Vietnam',
         'TZA': 'Tanzania', 'BOL': 'Bolivia', 'MDA': 'Moldova', 'BRN': 'Brunei', 'CPV': 'Cape Verde', 'GIB': 'Gibraltar'}

EU = set('AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'.split())

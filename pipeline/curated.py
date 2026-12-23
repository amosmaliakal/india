"""Hand-kept lists. Anything here is an editorial or reference table, and the app says so where it shows it."""
# name in the DataMeet state file → (postal-style code, display name)
STATES = {
 "Andaman & Nicobar": ("AN", "Andaman & Nicobar Islands"), "Andhra Pradesh": ("AP", "Andhra Pradesh"), "Arunachal Pradesh": ("AR", "Arunachal Pradesh"),
 "Assam": ("AS", "Assam"), "Bihar": ("BR", "Bihar"), "Chandigarh": ("CH", "Chandigarh"), "Chhattisgarh": ("CG", "Chhattisgarh"),
 "Dadra and Nagar Haveli and Daman and Diu": ("DH", "Dadra & Nagar Haveli and Daman & Diu"), "Delhi": ("DL", "Delhi"), "Goa": ("GA", "Goa"),
 "Gujarat": ("GJ", "Gujarat"), "Haryana": ("HR", "Haryana"), "Himachal Pradesh": ("HP", "Himachal Pradesh"), "Jammu & Kashmir": ("JK", "Jammu & Kashmir"),
 "Jharkhand": ("JH", "Jharkhand"), "Karnataka": ("KA", "Karnataka"), "Kerala": ("KL", "Kerala"), "Ladakh": ("LA", "Ladakh"), "Lakshadweep": ("LD", "Lakshadweep"),
 "Madhya Pradesh": ("MP", "Madhya Pradesh"), "Maharashtra": ("MH", "Maharashtra"), "Manipur": ("MN", "Manipur"), "Meghalaya": ("ML", "Meghalaya"),
 "Mizoram": ("MZ", "Mizoram"), "Nagaland": ("NL", "Nagaland"), "Odisha": ("OD", "Odisha"), "Puducherry": ("PY", "Puducherry"), "Punjab": ("PB", "Punjab"),
 "Rajasthan": ("RJ", "Rajasthan"), "Sikkim": ("SK", "Sikkim"), "Tamil Nadu": ("TN", "Tamil Nadu"), "Telangana": ("TG", "Telangana"), "Tripura": ("TR", "Tripura"),
 "Uttar Pradesh": ("UP", "Uttar Pradesh"), "Uttarakhand": ("UK", "Uttarakhand"), "West Bengal": ("WB", "West Bengal"),
}
UTS = {"AN", "CH", "DH", "DL", "JK", "LA", "LD", "PY"}
# Census CSV state → code (2011 names); Telangana and Ladakh are split out by district code
CENSUS_STATE = {
 "ANDAMAN AND NICOBAR ISLANDS": "AN", "ANDHRA PRADESH": "AP", "ARUNACHAL PRADESH": "AR", "ASSAM": "AS", "BIHAR": "BR", "CHANDIGARH": "CH", "CHHATTISGARH": "CG",
 "DADRA AND NAGAR HAVELI": "DH", "DAMAN AND DIU": "DH", "GOA": "GA", "GUJARAT": "GJ", "HARYANA": "HR", "HIMACHAL PRADESH": "HP", "JAMMU AND KASHMIR": "JK",
 "JHARKHAND": "JH", "KARNATAKA": "KA", "KERALA": "KL", "LAKSHADWEEP": "LD", "MADHYA PRADESH": "MP", "MAHARASHTRA": "MH", "MANIPUR": "MN", "MEGHALAYA": "ML",
 "MIZORAM": "MZ", "NAGALAND": "NL", "NCT OF DELHI": "DL", "ORISSA": "OD", "PONDICHERRY": "PY", "PUNJAB": "PB", "RAJASTHAN": "RJ", "SIKKIM": "SK",
 "TAMIL NADU": "TN", "TRIPURA": "TR", "UTTAR PRADESH": "UP", "UTTARAKHAND": "UK", "WEST BENGAL": "WB",
}
TELANGANA = {"Adilabad", "Nizamabad", "Karimnagar", "Medak", "Hyderabad", "Rangareddy", "Mahbubnagar", "Nalgonda", "Warangal", "Khammam"}
LADAKH = {"Leh(Ladakh)", "Leh", "Kargil"}

# Census 2011 urban agglomerations of a million or more: (name, population, lat, lon, extra census districts whose figures it takes, by name)
UA = [
 ("Mumbai", 18394912, 19.076, 72.877, ["Mumbai", "Mumbai Suburban", "Thane"]), ("Delhi", 16349831, 28.644, 77.216, "ALL:DL"),
 ("Kolkata", 14057991, 22.573, 88.364, ["Kolkata", "Haora", "North Twenty Four Parganas"]), ("Chennai", 8653521, 13.083, 80.270, ["Chennai", "Thiruvallur", "Kancheepuram"]),
 ("Bengaluru", 8520435, 12.972, 77.594, []), ("Hyderabad", 7677018, 17.385, 78.487, ["Hyderabad", "Rangareddy"]), ("Ahmedabad", 6357693, 23.023, 72.571, []),
 ("Pune", 5057709, 18.520, 73.857, []), ("Surat", 4591246, 21.170, 72.831, []), ("Jaipur", 3046163, 26.912, 75.787, []), ("Kanpur", 2920496, 26.450, 80.332, []),
 ("Lucknow", 2902920, 26.847, 80.947, []), ("Nagpur", 2497870, 21.146, 79.088, []), ("Ghaziabad", 2375820, 28.669, 77.454, []), ("Indore", 2170295, 22.720, 75.858, []),
 ("Coimbatore", 2136916, 11.017, 76.956, []), ("Kochi", 2119724, 9.981, 76.300, []), ("Patna", 2049156, 25.594, 85.137, []), ("Kozhikode", 2028399, 11.259, 75.780, []),
 ("Bhopal", 1886100, 23.260, 77.413, []), ("Thrissur", 1861269, 10.527, 76.214, []), ("Vadodara", 1822221, 22.307, 73.181, []), ("Agra", 1760285, 27.177, 78.008, []),
 ("Visakhapatnam", 1728128, 17.687, 83.218, []), ("Malappuram", 1699060, 11.051, 76.071, []), ("Thiruvananthapuram", 1679754, 8.524, 76.937, []), ("Kannur", 1640986, 11.874, 75.370, []),
 ("Ludhiana", 1618879, 30.901, 75.857, []), ("Nashik", 1561809, 19.998, 73.790, []), ("Vijayawada", 1476931, 16.506, 80.648, []), ("Madurai", 1465625, 9.925, 78.120, []),
 ("Varanasi", 1432280, 25.318, 82.974, []), ("Meerut", 1420902, 28.984, 77.706, []), ("Faridabad", 1414050, 28.409, 77.318, []), ("Rajkot", 1390640, 22.304, 70.802, []),
 ("Jamshedpur", 1339438, 22.805, 86.203, []), ("Jabalpur", 1268848, 23.182, 79.987, []), ("Srinagar", 1264202, 34.084, 74.797, []), ("Asansol", 1243414, 23.684, 86.983, []),
 ("Prayagraj", 1212395, 25.436, 81.846, []), ("Dhanbad", 1196214, 23.796, 86.430, []), ("Chhatrapati Sambhajinagar (Aurangabad)", 1193167, 19.876, 75.343, []), ("Amritsar", 1183549, 31.634, 74.872, []),
 ("Jodhpur", 1138300, 26.239, 73.024, []), ("Ranchi", 1126720, 23.344, 85.310, []), ("Raipur", 1123558, 21.251, 81.630, []), ("Gwalior", 1117740, 26.218, 78.183, []),
 ("Kollam", 1110668, 8.893, 76.614, []), ("Durg-Bhilai", 1064222, 21.190, 81.285, []), ("Chandigarh", 1026459, 30.733, 76.779, []), ("Tiruchirappalli", 1022518, 10.790, 78.705, []),
 ("Kota", 1001694, 25.214, 75.865, []),
]

# UNESCO World Heritage properties in India (44 as of 2025). kind: natural | landmark | university (ancient seats of learning); year = inscription
WONDERS = [
 ("Taj Mahal", "landmark", 27.1751, 78.0421, 1983, "taj"), ("Agra Fort", "landmark", 27.1795, 78.0211, 1983, "fort"), ("Ajanta Caves", "landmark", 20.5519, 75.7033, 1983, "cave"),
 ("Ellora Caves", "landmark", 20.0268, 75.1779, 1983, "cave"), ("Sun Temple, Konark", "landmark", 19.8876, 86.0945, 1984, "temple"), ("Mahabalipuram", "landmark", 12.6208, 80.1926, 1984, "gopuram"),
 ("Kaziranga National Park", "natural", 26.5775, 93.1711, 1985, "forest"), ("Manas Wildlife Sanctuary", "natural", 26.7250, 91.0300, 1985, "forest"), ("Keoladeo National Park", "natural", 27.1593, 77.5232, 1985, "forest"),
 ("Churches & Convents of Goa", "landmark", 15.5009, 73.9116, 1986, "mission"), ("Khajuraho", "landmark", 24.8318, 79.9199, 1986, "temple"), ("Hampi", "landmark", 15.3350, 76.4600, 1986, "gopuram"),
 ("Fatehpur Sikri", "landmark", 27.0945, 77.6679, 1986, "fort"), ("Pattadakal", "landmark", 15.9483, 75.8164, 1987, "temple"), ("Elephanta Caves", "landmark", 18.9633, 72.9315, 1987, "cave"),
 ("Great Living Chola Temples", "landmark", 10.7828, 79.1318, 1987, "gopuram"), ("Sundarbans National Park", "natural", 21.9497, 88.8000, 1987, "forest"),
 ("Nanda Devi & Valley of Flowers", "natural", 30.7167, 79.6667, 1988, "peak"), ("Sanchi Stupa", "landmark", 23.4794, 77.7399, 1989, "stupa"), ("Humayun's Tomb", "landmark", 28.5933, 77.2507, 1993, "taj"),
 ("Qutb Minar", "landmark", 28.5245, 77.1855, 1993, "minar"), ("Darjeeling Himalayan Railway", "landmark", 27.0410, 88.2663, 1999, "railway"), ("Mahabodhi Temple, Bodh Gaya", "landmark", 24.6960, 84.9914, 2002, "temple"),
 ("Bhimbetka Rock Shelters", "landmark", 22.9372, 77.6125, 2003, "canyon"), ("Chhatrapati Shivaji Terminus", "landmark", 18.9400, 72.8353, 2004, "rotunda"), ("Champaner-Pavagadh", "landmark", 22.4833, 73.5333, 2004, "fort"),
 ("Red Fort", "landmark", 28.6562, 77.2410, 2007, "fort"), ("Jantar Mantar, Jaipur", "landmark", 26.9248, 75.8246, 2010, "obelisk"), ("Western Ghats", "natural", 10.1667, 77.0667, 2012, "forest"),
 ("Hill Forts of Rajasthan", "landmark", 24.8879, 74.6451, 2013, "fort"), ("Rani-ki-Vav", "landmark", 23.8589, 72.1018, 2014, "cave"), ("Great Himalayan National Park", "natural", 31.8333, 77.5833, 2014, "peak"),
 ("Nalanda Mahavihara", "university", 25.1366, 85.4439, 2016, "brickhall"), ("Khangchendzonga National Park", "natural", 27.7650, 88.3772, 2016, "peak"), ("Capitol Complex, Chandigarh", "landmark", 30.7570, 76.8053, 2016, "memorial"),
 ("Historic City of Ahmedabad", "landmark", 23.0264, 72.5881, 2017, "quarter"), ("Victorian Gothic & Art Deco Mumbai", "landmark", 18.9299, 72.8300, 2018, "quarter"), ("Jaipur City", "landmark", 26.9239, 75.8267, 2019, "quarter"),
 ("Dholavira", "landmark", 23.8877, 70.2142, 2021, "mound"), ("Ramappa Temple", "landmark", 18.2592, 79.9431, 2021, "temple"), ("Santiniketan", "university", 23.6814, 87.6855, 2023, "redhall"),
 ("Hoysala Temples", "landmark", 13.2130, 75.9945, 2023, "temple"), ("Moidams of the Ahom Dynasty", "landmark", 26.9413, 94.8850, 2024, "mound"), ("Maratha Military Landscapes", "landmark", 18.2335, 73.4406, 2025, "fort"),
]
TOP_WONDERS = ["Taj Mahal", "Hampi", "Red Fort", "Kaziranga National Park", "Khajuraho", "Sun Temple, Konark", "Great Living Chola Temples", "Ajanta Caves", "Nanda Devi & Valley of Flowers", "Sanchi Stupa", "Mahabodhi Temple, Bodh Gaya", "Sundarbans National Park", "Dholavira", "Western Ghats", "Nalanda Mahavihara", "Khangchendzonga National Park", "Hill Forts of Rajasthan", "Rani-ki-Vav"]

# Famous regional products, the map's "luxury resources": (type, name, lat, lon, detail)
PRODUCTS = [
 ("tea", "Darjeeling tea", 26.95, 88.30, "Darjeeling hills, West Bengal"), ("tea", "Assam tea", 27.30, 94.90, "Upper Brahmaputra valley, Assam"), ("tea", "Nilgiri tea", 11.35, 76.80, "Nilgiri hills, Tamil Nadu"), ("tea", "Kangra tea", 32.10, 76.27, "Kangra valley, Himachal Pradesh"),
 ("coffee", "Coorg coffee", 12.34, 75.80, "Kodagu, Karnataka"), ("coffee", "Chikmagalur coffee", 13.32, 75.77, "Baba Budan hills, Karnataka"), ("coffee", "Araku Valley coffee", 18.33, 82.87, "Eastern Ghats, Andhra Pradesh"),
 ("spices", "Alleppey green cardamom", 9.70, 77.15, "Cardamom hills, Kerala"), ("spices", "Malabar pepper", 11.61, 76.08, "Wayanad, Kerala"), ("spices", "Guntur Sannam chilli", 16.31, 80.44, "Guntur, Andhra Pradesh"), ("spices", "Kashmir saffron", 34.01, 74.93, "Pampore, Jammu & Kashmir"), ("spices", "Lakadong turmeric", 25.45, 92.35, "Jaintia hills, Meghalaya"), ("spices", "Unjha cumin", 23.80, 72.39, "Unjha, Gujarat"), ("spices", "Sikkim large cardamom", 27.45, 88.50, "North Sikkim"),
 ("silk", "Mysore silk", 12.30, 76.65, "Mysuru, Karnataka"), ("silk", "Banarasi silk", 25.33, 83.02, "Varanasi, Uttar Pradesh"), ("silk", "Kanchipuram silk", 12.83, 79.70, "Kanchipuram, Tamil Nadu"), ("silk", "Muga silk", 26.17, 91.60, "Sualkuchi, Assam"), ("silk", "Bhagalpur silk", 25.24, 86.98, "Bhagalpur, Bihar"),
 ("fruit", "Alphonso mango", 16.99, 73.31, "Ratnagiri, Maharashtra"), ("fruit", "Malihabadi Dussehri mango", 26.92, 80.71, "Malihabad, Uttar Pradesh"), ("fruit", "Nagpur orange", 21.27, 78.58, "Vidarbha, Maharashtra"), ("fruit", "Shahi litchi", 26.12, 85.39, "Muzaffarpur, Bihar"), ("fruit", "Kinnaur apples", 31.54, 78.27, "Kinnaur, Himachal Pradesh"),
 ("salt", "Little Rann salt pans", 23.45, 71.30, "Kharaghoda, Gujarat"), ("salt", "Sambhar Lake salt", 26.92, 75.10, "Sambhar, Rajasthan"), ("salt", "Thoothukudi salt pans", 8.75, 78.15, "Thoothukudi, Tamil Nadu"),
 ("diamond", "Majhgawan diamond mine", 24.64, 80.03, "Panna, Madhya Pradesh"), ("gold", "Hutti gold mine", 16.20, 76.66, "Raichur, Karnataka"),
 ("iron", "Bailadila iron ore", 18.70, 81.22, "Dantewada, Chhattisgarh"), ("iron", "Noamundi iron ore", 22.15, 85.50, "West Singhbhum, Jharkhand"), ("iron", "Ballari iron ore", 15.05, 76.55, "Sandur-Ballari, Karnataka"), ("iron", "Barbil-Joda iron ore", 22.05, 85.40, "Keonjhar, Odisha"),
 ("coal", "Jharia coalfield", 23.75, 86.42, "Dhanbad, Jharkhand"), ("coal", "Raniganj coalfield", 23.62, 87.13, "Paschim Bardhaman, West Bengal"), ("coal", "Korba coalfield", 22.35, 82.68, "Korba, Chhattisgarh"), ("coal", "Singrauli coalfield", 24.15, 82.67, "Singrauli, Madhya Pradesh"), ("coal", "Talcher coalfield", 20.95, 85.15, "Angul, Odisha"), ("coal", "Singareni coalfield", 17.52, 80.62, "Kothagudem, Telangana"), ("coal", "Neyveli lignite", 11.60, 79.48, "Cuddalore, Tamil Nadu"),
 ("bauxite", "Panchpatmali bauxite", 18.86, 83.03, "Koraput, Odisha"), ("copper", "Malanjkhand copper", 22.02, 80.71, "Balaghat, Madhya Pradesh"), ("copper", "Khetri copper", 28.00, 75.79, "Jhunjhunu, Rajasthan"), ("lead_zinc", "Rampura Agucha zinc", 25.83, 74.73, "Bhilwara, Rajasthan"), ("uranium", "Jaduguda uranium", 22.65, 86.35, "East Singhbhum, Jharkhand"),
 ("oil", "Digboi oilfield", 27.39, 95.62, "Asia's oldest working oilfield, Assam"), ("oil", "Barmer oilfields (Mangala)", 25.95, 71.45, "Barmer, Rajasthan"), ("oil", "Ankleshwar oilfield", 21.62, 73.00, "Bharuch, Gujarat"),
]
# The central government's major ports, listed clockwise from Gujarat. No tonnage: no consistent port-by-port table was available to this build.
PORTS = [
 ("Deendayal Port (Kandla)", 23.02, 70.22), ("Mumbai Port", 18.94, 72.85), ("Jawaharlal Nehru Port (Nhava Sheva)", 18.95, 72.95), ("Mormugao Port", 15.41, 73.80), ("New Mangalore Port", 12.93, 74.82),
 ("Cochin Port", 9.96, 76.27), ("V.O. Chidambaranar Port (Thoothukudi)", 8.75, 78.20), ("Chennai Port", 13.09, 80.30), ("Kamarajar Port (Ennore)", 13.26, 80.34), ("Visakhapatnam Port", 17.69, 83.29),
 ("Paradip Port", 20.26, 86.67), ("Syama Prasad Mookerjee Port (Kolkata-Haldia)", 22.03, 88.09),
]

# Corrections to GeoNames towns, keyed (GeoNames name, state): (name to show, Census 2011 population or None to keep, lat, lon or None).
# Populations are entered by hand for towns whose GeoNames figure is plainly not a Census 2011 town.
TOWN_FIX = {
 ("Kallakurichi", "TN"): ("Viluppuram", 96253, 11.94, 79.49), ("Gorakhpur", "HR"): ("Fatehabad", 70777, 29.515, 75.455), ("Nowrangapur", "OD"): ("Nabarangpur", 29960, None, None), ("Teni", "TN"): ("Theni", 94453, None, None),
 ("Tirunelveli", "TN"): ("Tirunelveli", 473637, None, None), ("Bilimora", "GJ"): ("Navsari", 171109, 20.95, 72.93), ("Punasa", "MP"): ("Khandwa", 200738, 21.83, 76.35), ("Kushinagar", "UP"): ("Padrauna", 49723, 26.90, 83.98),
 ("Munnar", "KL"): ("Thodupuzha", 52045, 9.90, 76.72), ("Shyamnagar", "WB"): ("Serampore", 181842, 22.75, 88.34),
}
TOWN_RENAME = {"Sholapur": "Solapur", "Chanda": "Chandrapur", "Saugor": "Sagar", "Murwara": "Katni", "Bahraigh": "Bahraich", "Robertsonpet": "Kolar Gold Fields", "Fyzabad": "Ayodhya (Faizabad)", "Luckeesarai": "Lakhisarai", "Closepet": "Ramanagara",
 "Puruliya": "Purulia", "Koch Bihar": "Cooch Behar", "Panjim": "Panaji", "Sibsagar": "Sivasagar", "Chikmagalur": "Chikkamagaluru", "Mahesana": "Mehsana", "Punch": "Poonch", "Kopawor": "Kupwara", "Dohad": "Dahod", "Kulu": "Kullu", "Mothihari": "Motihari",
 "Bhabhua": "Bhabua", "Nimach": "Neemuch", "Gonda City": "Gonda", "Raj-Nandgaon": "Rajnandgaon", "Malakanagiri": "Malkangiri", "Bandipura": "Bandipora", "Ropar": "Rupnagar", "Garhchiroli": "Gadchiroli", "Tumkur": "Tumakuru", "Baud": "Boudh", "Saiha": "Siaha",
 "Maler Kotla": "Malerkotla", "Jayamkondacholapuram": "Jayankondam", "Paradip Garh": "Paradip", "Pandit Deen Dayal Upadhyaya Nagar": "Mughalsarai", "Jhumri Telaiya": "Koderma", "Narsimhapur": "Narsinghpur", "Rajaori": "Rajouri", "Jahanabad": "Jehanabad", "Ahilyanagar": "Ahmednagar", "Dharashiv": "Osmanabad", "Narmadapuram": "Hoshangabad", "Chapra": "Chhapra"}

"""County to region map, as in Table B1 of the technical appendix of the California AI-Unemployment Tracker (June 2026).

Table B1 prints "Mariposa (027)" under San Joaquin Valley. Code 027 is Inyo County, and Mariposa (043) is listed under
Middle Sierra, so 027 is read as Inyo here.
"""
REGIONS = {
    "Bay-Peninsula": "069 075 081 085",
    "Capital": "061 017 003 011 021 101 115 067 113",
    "Coastal": "053 087 079 083",
    "East Bay": "001 013",
    "Humboldt": "023",
    "Inland Empire": "065 071",
    "Los Angeles": "037",
    "Middle Sierra": "005 009 043 109",
    "North Bay": "097 095 041 055 033 045",
    "North State": "007 015 035 049 057 063 089 091 093 103 105",
    "Orange": "059",
    "San Joaquin Valley": "019 031 047 099 029 027 051 039 077 107",
    "Southern Border": "025 073",
    "Ventura": "111",
}
COUNTY_TO_REGION = {"06" + code: region for region, codes in REGIONS.items() for code in codes.split()}
assert len(COUNTY_TO_REGION) == 58

# readestPMG (the manga part, from Mihon) loads extension APKs that call its
# classes by name, so its code must keep its names. Mihon sets this in its own
# app rules; a library cannot, so readestPM sets it for the whole app here.
-dontobfuscate

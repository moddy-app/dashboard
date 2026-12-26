# Panel staff : nombre de serveurs

La page « Statistiques » affichait 432 serveurs (lignes de la table `guilds`,
serveurs quittés compris) contre 125 mesurés par le bot. Elle prend désormais
la jauge `bot.guilds` de `/staff/stats/overview`, avec `total_guilds` en repli.

Le backend corrige aussi `total_guilds`, mais son déploiement n’est pas encore
confirmé : ce repli côté dashboard rend l’affichage juste sans l’attendre.

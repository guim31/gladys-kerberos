# Kerberos.io

Amène dans Gladys les caméras surveillées par [Kerberos.io Agent](https://kerberos.io/)
(vidéosurveillance libre, un agent par caméra) : leur image, le mouvement qu'elles enregistrent, si
la caméra est en ligne, le dernier enregistrement et le nombre conservé. Un nouvel enregistrement
sur mouvement lance des scènes, avec l'image du moment, qu'une scène peut vous envoyer. Les scènes
peuvent aussi enregistrer une séquence et, si vous l'autorisez, désactiver puis réactiver les
enregistrements sur mouvement d'une caméra.

Testée contre un vrai Kerberos.io Agent en Docker (v3.16.1) avec une caméra réseau simulée, pas
encore sur une installation en service : vos retours sont les bienvenus sur
[GitHub](https://github.com/guim31/gladys-kerberos/issues) ou sur le forum Gladys.

## Ce qu'il vous faut

- Gladys 5.1 ou plus récent.
- Un ou plusieurs Kerberos.io Agent (Docker, Raspberry Pi, Linux), joignables depuis Gladys sur leur
  port web. Pas de compte Kerberos Hub : tout passe par l'API locale de chaque agent.
- L'identifiant des agents : `AGENT_USERNAME` et `AGENT_PASSWORD`, `root` / `root` par défaut.
- Une **zone de mouvement** dessinée dans chaque agent (Settings → Conditions → Region Of
  Interest) : sans elle, Kerberos ne détecte aucun mouvement et n'enregistre rien.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, cherchez **Kerberos.io** et installez-la.
2. Dans son onglet **Configuration**, renseignez :
   - **Adresses des agents** : l'adresse de chaque agent, séparées par des virgules, ex.
     `192.168.1.20:8080, 192.168.1.20:8081`. Sans port, 80 est utilisé ; ajoutez `https://`
     derrière un proxy inverse. Chaque adresse devient un appareil Gladys : la changer plus tard
     crée un nouvel appareil.
   - **Nom d'utilisateur** et **Mot de passe** : les mêmes pour tous les agents (`root` et un mot de
     passe vide valent les réglages par défaut de Kerberos).
   - **Vérification du mouvement** : fréquence de lecture de chaque agent (5, 10 ou 30 secondes, 5
     par défaut).
   - **Rafraîchissement des images** : fréquence d'envoi de l'image de chaque caméra à Gladys (de
     30 secondes à 15 minutes, 1 minute par défaut, ou seulement sur mouvement). Un nouvel
     enregistrement en envoie aussi une aussitôt.
   - **Durée du mouvement** : temps pendant lequel la fonctionnalité **Mouvement** reste à 1 après un
     nouvel enregistrement (de 30 secondes à 5 minutes, 1 minute par défaut).
   - **Autoriser l'arrêt des enregistrements** : désactivé par défaut. Activé, la fonctionnalité
     **Enregistrement sur mouvement** devient un interrupteur, et l'action de scène et le bouton du
     widget fonctionnent. Pour une caméra déjà ajoutée, cliquez sur **Mettre à jour** dans l'onglet
     **Découverte**.
   - **Langue des noms** : la langue des noms donnés aux fonctionnalités à l'ajout d'une caméra.
3. Enregistrez, puis ouvrez l'onglet **Découverte** : un appareil par agent, nommé comme dans
   Kerberos. Ajoutez ceux que vous voulez.
4. **Vérifier les agents** montre ce que lit l'intégration : version, caméra en ligne,
   enregistrements, pour chaque agent. Le message est rouge si l'un d'eux échoue.

## Les appareils Gladys

Chaque agent Kerberos devient une caméra Gladys avec :

| Fonctionnalité                   | Ce que c'est                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Image**                        | L'image de la caméra, envoyée au rythme choisi et aussitôt sur mouvement.                         |
| **Mouvement**                    | 1 quand l'agent démarre un nouvel enregistrement sur mouvement, retour à 0 après la durée.        |
| **Dernier enregistrement**       | Date et heure du dernier enregistrement.                                                          |
| **Enregistrements**              | Nombre d'enregistrements conservés par l'agent.                                                   |
| **Enregistrement sur mouvement** | 1 quand l'agent enregistre sur mouvement. Lecture seule, sauf autorisation dans la configuration. |

Kerberos liste un enregistrement dès qu'il commence (moins d'une seconde après la première image en
mouvement, constaté sur un vrai agent) : l'intégration lit cette liste et prend chaque nouvel
enregistrement pour un mouvement. Une séquence enregistrée à la demande (action de scène, widget)
n'est pas un mouvement. En mode **enregistrement continu**, chaque enregistrement est une tranche de
temps : **Mouvement** reste alors à 0.

Si l'agent répond et reçoit l'image de sa caméra, cela se voit sur le badge de l'appareil :
**local** quand tout va bien, avec une pastille orange quand l'agent répond mais que la caméra
n'envoie plus rien, **injoignable** quand l'agent ne répond pas.

## Widget du tableau de bord

**Caméra Kerberos** montre l'image d'une caméra, si elle est en ligne, le mouvement, le dernier
enregistrement et si elle enregistre sur mouvement, et deux boutons : **Enregistrer** et **Nouvelle
image**. Avec **Autoriser l'arrêt des enregistrements**, un troisième bouton désactive les
enregistrements sur mouvement (après confirmation) ou les réactive. **Afficher les boutons** permet
de les masquer.

## Scènes

### Déclencheurs

- **Kerberos : mouvement détecté** : un agent démarre un nouvel enregistrement sur mouvement. Filtre
  : la caméra (vide = toutes). Variables : le nom de la caméra et l'heure de l'enregistrement.
  L'image du moment est d'abord envoyée à Gladys.
- **Kerberos : caméra hors ligne** : depuis 30 secondes, un agent n'a plus d'image de sa caméra, ou
  l'agent lui-même ne répond plus. Une fois par perte.

### Actions

- **Kerberos : enregistrer une séquence** : démarre tout de suite un enregistrement sur une caméra
  (de la durée réglée dans l'agent). Il ne compte pas comme un mouvement.
- **Kerberos : enregistrements sur mouvement** : active ou désactive les enregistrements sur
  mouvement d'une caméra, ou de toutes celles ajoutées dans Gladys si la caméra est laissée vide.
  Demande **Autoriser l'arrêt des enregistrements**. Sortie : le nombre de caméras modifiées.
  L'agent redémarre sa capture quelques secondes.

L'action **Envoyer une image de caméra** du cœur envoie la dernière image d'une caméra : juste après
**Kerberos : mouvement détecté**, c'est l'image de ce moment.

### Idées de scènes

- **Intrusion** : **Kerberos : mouvement détecté** sur la caméra « Jardin », quand personne n'est
  là → **Envoyer une image de caméra** de cette caméra sur votre téléphone.
- **Porte ouverte** : un détecteur d'ouverture s'ouvre → **Kerberos : enregistrer une séquence** sur
  la caméra de l'entrée.
- **Intimité à la maison** : quand quelqu'un rentre, **Kerberos : enregistrements sur mouvement**,
  Désactiver, sur les caméras intérieures ; Activer quand tout le monde part.
- **Caméra perdue** : **Kerberos : caméra hors ligne** → envoyer un message avec le nom de la
  caméra.

## Dépannage

- **« Aucun agent Kerberos ne répond »** : ouvrez `http://<adresse>` dans un navigateur : la page de
  connexion de l'agent doit s'afficher. Vérifiez le port publié par Docker et qu'aucun pare-feu ne
  bloque Gladys.
- **« L'agent Kerberos refuse l'identifiant ou le mot de passe »** : ce sont `AGENT_USERNAME` et
  `AGENT_PASSWORD` de l'agent (`root` / `root` par défaut), les mêmes pour tous les agents.
- **Le mouvement reste à 0** : dessinez une zone de mouvement dans l'agent, et vérifiez qu'il
  enregistre sur mouvement (pas en continu). Un nouvel enregistrement apparaît dans le tableau de
  bord de l'agent à chaque mouvement.
- **« L'agent a gardé son réglage »** : l'enregistrement est fixé par `AGENT_CAPTURE_RECORDING` dans
  l'environnement de l'agent (Docker Compose) : retirez la variable pour le piloter depuis Gladys.
- **Pas d'image dans Gladys** : Gladys refuse une image de plus de 150 Ko ; baissez la largeur de
  base de l'agent (réglages de sa caméra, 640 pixels par défaut).
- **Plus de détails** : les logs de l'intégration (Intégrations → Kerberos.io → Logs) ; passez
  `LOG_LEVEL` à `debug` pour voir chaque requête.

## Limites

- Pas de vidéo en direct : Gladys montre des images, envoyées au rythme choisi (Gladys garde 12
  images par minute et par caméra au plus). Le direct se regarde dans Kerberos.
- Le mouvement se lit dans les enregistrements, toutes les quelques secondes : enregistrements
  désactivés, aucun mouvement n'est vu ; un mouvement pendant un enregistrement en cours le prolonge
  et ne déclenche rien de nouveau.
- Un seul identifiant pour tous les agents. Kerberos Hub, Factory, ONVIF (PTZ, entrées, sorties) et
  les enregistrements eux-mêmes ne sont pas couverts.
- Désactiver les enregistrements réécrit toute la configuration de l'agent, comme le fait sa propre
  interface web.
- Testée avec Kerberos.io Agent v3.16.1 en Docker et une caméra simulée, sans vraie installation :
  vos retours sont les bienvenus.

Cette intégration n'est pas affiliée à Kerberos.io.

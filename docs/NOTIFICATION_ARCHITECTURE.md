# Notification architecture

Phase 9 extends the existing StudentNotification inbox. Private messages, questions, answers and visible support updates create generic entries without private content. Student and counsellor recipients use their existing boundaries. Publications have a nullable foreign key and a uniqueness constraint per recipient. Inbox links open the relevant engagement tab. The preference switch controls optional educational announcement notices. Essential service notices remain available. No promotional consent or external campaign is enabled.

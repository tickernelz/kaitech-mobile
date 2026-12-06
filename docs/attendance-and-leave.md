# Attendance and time off

Team accounts whose server runs `kaitech_hr` check in and out from the phone and ask for time off. The server contract is `docs/kaitech_hr-attendance-and-leave.md` in the lab0 repository; the screens follow the "Absen dan Cuti" frames of the Kaitim design ([specification](design/spec/absen-dan-cuti.md), [deviations](design/figcraft-deviations.md)).

## Where it opens

- The Beranda card at the top of Beranda, two taps from opening the app: the card, then the round button on Absen.
- The Absen and Cuti tiles under Attendance on Kerja.
- `/absen` in a chat composer.

All three appear only when `GET /kaitech_mobile/attendance` answers, so an account without an employee or a server without `kaitech_hr` sees none of them.

## Check in and out

1. Absen checks the location quietly when location is already allowed, and asks for it when the round button is pressed.
2. The position goes to `POST /kaitech_mobile/attendance/locate` with its accuracy, its fix time and whether the phone reports it as mocked. Only an `inside` verdict returns a check token, valid 180 seconds; the app treats it as expired 15 seconds early.
3. Inside the radius the face camera opens. The photo is resized to at most 1024 px JPEG and, on Android, checked with the selfie segmenter in `modules/kaitech-video-effects` (`personShare`): a frame with fewer than 8% pixels the model reads as a person (a wall, a floor, a person far away) is refused and not sent. The model separates people from background; it does not find faces, so some objects and animals pass (measured on ZHA-9415: a coffee cup 0.19, a cat 0.93, a brick wall 0.00, a person filling the frame 0.55 to 0.62). The photo is evidence for HR and the manager, who stay the ones checking it. iOS has no segmenter and sends the photo unchecked. The model is loaded as soon as the location check returns a check token, so the first photo does not wait for it.
4. `POST /kaitech_mobile/attendance/punch` records the attendance with the server's clock. An expired or spent token sends the person back to check the location again.

Outside the radius, with a fake, inaccurate or old position, with location off or not allowed, or when the company has no office, the screen explains why and offers a correction: a reason from a list plus a note, sent with the position when there is one. The server records the attendance at once, pending the manager's review; a pending correction can be taken back from Absen or Riwayat.

## Face photos on the phone

The camera file and the resized copy are deleted as soon as the upload ends, fails or the photo is refused, and any file left when the camera screen closes is deleted then. Nothing is kept for later sending. The server keeps the photo for HR and the direct manager only, as the camera screen says.

## Time off

Ajukan cuti lists the types the server allows with their remaining days, takes start and end dates and a substitute, and shows the server preview: working days and who approves. A substitute on leave, already covering, or not working on those dates is greyed in the picker; a clash the server finds marks the dates. Up to five PDF, JPEG or PNG attachments of 10 MB each go with the request. Requests repeat safely: a retry of the same request reuses its key. My requests lists every request with its state, and a waiting request or approved time off that has not started can be cancelled.

## Permissions

Location (when in use) and camera. The iOS purpose strings and the in-app explanations name attendance next to the earlier uses.

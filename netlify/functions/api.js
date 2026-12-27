if (route === '/auth/forgot-password' && method === 'POST') {
      const body = await req.json();
      const email = String(body.email || '').trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: 'Enter a valid email address' }, 400);
      }

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const target = users.find((u) => (u.email && u.email === email) || u.username === email);
      if (!target) {
        return json({ error: 'No account found for that email' }, 404);
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const otpHash = await bcrypt.hash(otp, 10);

      const otpStore = store('frame-otps');
      await otpStore.setJSON(`otp-${target.id}`, {
        otpHash,
        expiresAt: Date.now() + OTP_TTL_MS,
      });

      await sendOtpEmail(email, otp, target.username);
      return json({ ok: true, message: 'OTP sent to your email' });
    }

    if (route === '/auth/reset-password' && method === 'POST') {
      const body = await req.json();
      const email = String(body.email || '').trim().toLowerCase();
      const otp = String(body.otp || '').trim();
      const newPassword = String(body.newPassword || '');

      if (!email || !otp) return json({ error: 'Email and OTP are required' }, 400);
      if (newPassword.length < 4) return json({ error: 'New password must be at least 4 characters' }, 400);

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const idx = users.findIndex((u) => (u.email && u.email === email) || u.username === email);
      if (idx === -1) return json({ error: 'Account not found' }, 404);

      const target = users[idx];
      const otpStore = store('frame-otps');
      const record = await otpStore.get(`otp-${target.id}`, { type: 'json' });
      if (!record || Date.now() > record.expiresAt) {
        return json({ error: 'OTP expired or not requested' }, 400);
      }

      const valid = await bcrypt.compare(otp, record.otpHash);
      if (!valid) return json({ error: 'Invalid OTP code' }, 401);

      target.passwordHash = await bcrypt.hash(newPassword, 10);
      users[idx] = target;
      await usersStore.setJSON('all-users', users);
      await otpStore.delete(`otp-${target.id}`);

      const token = jwt.sign({ id: target.id, username: target.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: target.id, username: target.username } });
    }
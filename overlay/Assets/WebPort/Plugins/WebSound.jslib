mergeInto(LibraryManager.library, {
	$silence: {
		node: function () {
			return { gain: { value: 1 }, connect: function () { }, disconnect: function () { } };
		},

		source: function (context) {
			var source = silence.node(), rate = 1, loop = false, position = 0, since = null, timer = 0;
			function end() {
				since = null;
				if (source.onended) source.onended();
			}
			function wait() {
				var now = context.currentTime;
				if (since === null) return;
				if (now > since) {
					position += (now - since) * rate;
					since = now;
				}
				clearTimeout(timer);
				if (!loop && rate > 0) timer = setTimeout(end, 1000 * (since - now + Math.max(0, source.buffer.duration - position) / rate));
			}
			Object.defineProperty(source, 'loop', { get: function () { return loop; }, set: function (value) { wait(); loop = value; wait(); } });
			source.playbackRate = { get value() { return rate; }, set value(value) { wait(); rate = value; wait(); } };
			source.start = function (when, offset) {
				since = Math.max(when, context.currentTime);
				position = offset;
				wait();
			};
			source.stop = function (when) {
				clearTimeout(timer);
				timer = setTimeout(end, 1000 * Math.max(0, when - context.currentTime));
			};
			return source;
		},

		Context: function () {
			var context = this;
			this.state = 'running';
			this.sampleRate = 44100;
			this.listener = { setPosition: function () { }, setOrientation: function () { } };
			this.createGain = silence.node;
			this.createPanner = function () { return Object.assign(silence.node(), { setPosition: function () { } }); };
			this.createBufferSource = function () { return silence.source(context); };
			this.decodeAudioData = function (data, done) {
				var seconds = new Float32Array(data, 0, 1)[0];
				done({ duration: seconds, length: Math.round(seconds * 44100), sampleRate: 44100, numberOfChannels: 1 });
			};
			Object.defineProperty(this, 'currentTime', { get: function () { return performance.now() / 1000; } });
			setTimeout(function () { context.onstatechange(); });
		}
	},

	$outputs__deps: ['$WEBAudio', '$jsAudioCreateChannel', '$silence'],
	$outputs__postset: 'if (Module.lite) window.AudioContext = silence.Context; else outputs.patch();',
	$outputs: {
		DIRECT: 1,
		MUFFLED: 2,
		selected: 0,
		amount: 0,
		context: null,
		filters: null,

		patch: function () {
			var create = jsAudioCreateChannel;
			jsAudioCreateChannel = function (callback, userData) {
				var channel = create(callback, userData);
				var configure = channel.configurePanningNodes, play = channel.playSoundClip, setPitch = channel.setPitch;
				channel.output = outputs.DIRECT;
				channel.configurePanningNodes = function () {
					configure.call(this);
					this.route();
				};
				channel.route = function () {
					if (!this.source) return;
					this.gain.disconnect();
					this.gain.connect(this.output === outputs.MUFFLED ? outputs.filter() : WEBAudio.audioContext.destination);
				};
				channel.playSoundClip = function (clip, time, offset) {
					this.output = outputs.selected || this.output;
					play.call(this, clip, time, offset);
				};
				channel.setPitch = function (pitch) {
					if (outputs.selected && outputs.selected !== this.output) {
						this.output = outputs.selected;
						this.route();
					}
					setPitch.call(this, pitch);
				};
				return channel;
			};
		},

		filter: function () {
			var context = WEBAudio.audioContext;
			if (outputs.context !== context) {
				outputs.context = context;
				outputs.filters = [0, 1].map(function () {
					var filter = context.createBiquadFilter();
					filter.type = 'lowpass';
					filter.Q.value = -0.72;
					return filter;
				});
				outputs.filters[0].connect(outputs.filters[1]);
				outputs.filters[1].connect(context.destination);
				outputs.muffle();
			}
			return outputs.filters[0];
		},

		muffle: function () {
			if (!outputs.filters) return;
			var frequency = outputs.amount > 0 ? 19800 * Math.pow(1 / 22, outputs.amount) : 22000;
			outputs.filters.forEach(function (filter) { filter.frequency.setTargetAtTime(frequency, outputs.context.currentTime, 0.01); });
		}
	},

	SelectSoundOutput__deps: ['$outputs'],
	SelectSoundOutput: function (output) { outputs.selected = output; },

	MuffleSounds__deps: ['$outputs'],
	MuffleSounds: function (amount) {
		outputs.amount = amount;
		outputs.muffle();
	},

	SoundBlocked__deps: ['$WEBAudio'],
	SoundBlocked: function () { return !WEBAudio.audioContext || WEBAudio.audioContext.state !== 'running'; }
});

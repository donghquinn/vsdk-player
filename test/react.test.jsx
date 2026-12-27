import { describe, it, expect, vi, beforeAll } from 'vitest';
import { StrictMode, createRef, act } from 'react';
import { createRoot } from 'react-dom/client';
import { VideoPlayer } from '../src/react/index.js';
import { VideoPlayer as Core } from '../src/index.js';

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

async function render(ui) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(ui));
  return { container, root, rerender: (next) => act(async () => root.render(next)) };
}

describe('<VideoPlayer>', () => {
  it('mounts one player under StrictMode and exposes the core instance on ref', async () => {
    const ref = createRef();
    const { container, root } = await render(
      <StrictMode>
        <VideoPlayer ref={ref} src="/a.mp4" className="wrap" />
      </StrictMode>
    );
    expect(container.querySelectorAll('.vsdk')).toHaveLength(1);
    expect(container.querySelector('.wrap > .vsdk')).not.toBeNull();
    expect(ref.current).toBeInstanceOf(Core);
    expect(ref.current.video.getAttribute('src')).toBe('/a.mp4');
    await act(async () => root.unmount());
    expect(container.querySelector('.vsdk')).toBeNull();
  });

  it('updates src, loop, title and chapters live without re-creating the player', async () => {
    const ref = createRef();
    const { rerender } = await render(<VideoPlayer ref={ref} src="/a.mp4" />);
    const first = ref.current;
    await rerender(<VideoPlayer ref={ref} src="/b.mp4" loop title="Hi" chapters={[{ start: 0, title: 'One' }]} />);
    expect(ref.current).toBe(first);
    expect(first.video.getAttribute('src')).toBe('/b.mp4');
    expect(first.loop).toBe(true);
    expect(first.element.querySelector('.vsdk-top').textContent).toBe('Hi');
    expect(first.chapters).toEqual([{ start: 0, title: 'One' }]);
  });

  it('keeps the source when an equal inline array is passed again', async () => {
    const ref = createRef();
    const sources = () => [{ src: '/hd.mp4', label: 'HD' }, { src: '/sd.mp4', label: 'SD' }];
    const { rerender } = await render(<VideoPlayer ref={ref} sources={sources()} />);
    const spy = vi.spyOn(ref.current, 'setSource');
    await rerender(<VideoPlayer ref={ref} sources={sources()} />);
    expect(spy).not.toHaveBeenCalled();
  });

  it('calls the latest event handler props', async () => {
    const ref = createRef();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = await render(<VideoPlayer ref={ref} src="/a.mp4" onPlay={first} />);
    await rerender(<VideoPlayer ref={ref} src="/a.mp4" onPlay={second} />);
    await act(async () => { ref.current.play(); });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('passes options such as labels through on mount', async () => {
    const ref = createRef();
    await render(<VideoPlayer ref={ref} labels={{ player: '플레이어' }} />);
    expect(ref.current.element.getAttribute('aria-label')).toBe('플레이어');
  });
});

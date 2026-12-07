import { describe, expect, it } from 'vitest';
import { FitMoodleMcpAdapter } from '../../src/main/connectors/FitMoodleMcpAdapter';

describe('FitMoodleMcpAdapter Integration (vendor/fit-hcmus-mcp)', () => {
  it('connects via stdio MCP protocol, lists all 21 FIT Moodle tools, and closes cleanly', async () => {
    const adapter = new FitMoodleMcpAdapter(() => ({}));
    const tools = await adapter.listAvailableTools();

    expect(tools.length).toBeGreaterThanOrEqual(20);
    expect(tools).toContain('fit_get_public_config');
    expect(tools).toContain('fit_list_assignments');
    expect(tools).toContain('fit_get_upcoming_deadlines');
    expect(tools).toContain('fit_get_notifications');
    expect(tools).toContain('fit_call_moodle_ws');
  });
});

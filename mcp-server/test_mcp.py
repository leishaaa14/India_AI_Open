import asyncio
from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client


async def main():
    url = "http://127.0.0.1:8001/mcp"

    async with streamablehttp_client(url) as (read, write, _):
        async with ClientSession(read, write) as session:
            await session.initialize()

            print("\n========== MCP CONNECTION ==========")
            print("Connected successfully")

            tools = await session.list_tools()

            print("\n========== REGISTERED TOOLS ==========")
            for tool in tools.tools:
                print("PASS:", tool.name)

            expected = {
                "search_restaurants",
                "get_menu",
                "add_to_cart",
                "view_cart",
                "preview_order",
                "place_order",
                "track_order",
                "cancel_order",
            }

            actual = {tool.name for tool in tools.tools}
            assert expected.issubset(actual), "Missing MCP tools"

            print("\n========== LIVE TOOL TESTS ==========")

            result = await session.call_tool(
                "search_restaurants",
                {"city": "Bengaluru"}
            )
            assert not result.isError
            print("PASS: search_restaurants")

            result = await session.call_tool(
                "get_menu",
                {"restaurant_id": "R001"}
            )
            assert not result.isError
            print("PASS: get_menu")

            result = await session.call_tool(
                "view_cart",
                {}
            )
            assert not result.isError
            print("PASS: view_cart")

            print("\n========== MCP TESTS PASSED ==========")


if __name__ == "__main__":
    asyncio.run(main())
